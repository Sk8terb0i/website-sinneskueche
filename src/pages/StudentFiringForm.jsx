import React, {
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo,
} from "react";
import { getFunctions, httpsCallable } from "firebase/functions";
import { storage, db } from "../firebase";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import {
  doc,
  getDoc,
  updateDoc,
  setDoc,
  collection,
  query,
  where,
  getDocs,
  serverTimestamp,
} from "firebase/firestore";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import Header from "../components/Header/Header";
import AtelierSelect from "../components/UI/AtelierSelect";
import { useIsMobile } from "../hooks/useIsMobile";
import { getCroppedImg } from "../utils/imageUtils";
import Cropper from "react-easy-crop";
import {
  Camera,
  UploadCloud,
  CheckCircle,
  Loader2,
  XCircle,
  Search,
  PlusCircle,
  Home,
  User as UserIcon,
  ArrowRight,
  ArrowLeft,
  Flame,
  AlertCircle,
  Clock,
  Package,
  User,
  ChevronDown,
} from "lucide-react";

export default function StudentFiringForm() {
  const navigate = useNavigate();
  // FIXED: Destructured userData
  const { currentUser, userData } = useAuth();

  const [step, setStep] = useState("email");
  const [activeTab, setActiveTab] = useState("ready");
  const [userCode, setUserCode] = useState("");

  const [lang, setLang] = useState(() => {
    const savedLang = localStorage.getItem("userLanguage");
    return savedLang === "de" || savedLang === "en" ? savedLang : "en";
  });

  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestLanguage, setGuestLanguage] = useState(lang);

  const [existingObjects, setExistingObjects] = useState([]);
  const [abandonedObjects, setAbandonedObjects] = useState([]);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [claimingPiece, setClaimingPiece] = useState(null);

  const [claimCode, setClaimCode] = useState("");
  const [claimName, setClaimName] = useState("");

  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);

  const [isProfileDropdownOpen, setIsProfileDropdownOpen] = useState(false);
  const profileDropdownRef = useRef(null);

  // FIXED: Added missing states
  const [selectedProfileId, setSelectedProfileId] = useState("main");
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);

  const onCropComplete = useCallback((croppedArea, croppedAreaPixels) => {
    setCroppedAreaPixels(croppedAreaPixels);
  }, []);

  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState("");
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  const isMobile = useIsMobile(768);

  useEffect(() => {
    return () => {
      if (imagePreview && imagePreview.startsWith("blob:")) {
        URL.revokeObjectURL(imagePreview);
      }
    };
  }, [imagePreview]);

  // FIXED: allProfiles definition
  const allProfiles = useMemo(() => {
    const profiles = [{ id: "main", name: lang === "de" ? "Mich" : "Me" }];
    if (userData?.linkedProfiles) {
      userData.linkedProfiles.forEach((p) => {
        profiles.push({
          id: p.id,
          name: `${p.firstName} ${p.lastName}`.trim(),
          email: p.email,
        });
      });
    }
    return profiles;
  }, [userData, lang]);

  const fetchAbandoned = useCallback(async () => {
    try {
      const q = query(
        collection(db, "firings"),
        where("status", "==", "abandoned"),
      );
      const snap = await getDocs(q);
      setAbandonedObjects(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch (e) {
      console.error(e);
    }
  }, []);

  const fetchPieces = useCallback(
    async (targetCode) => {
      if (!targetCode) return;
      setLoading(true);
      setError("");
      try {
        const lookupFn = httpsCallable(getFunctions(), "getStudentObjects");
        const res = await lookupFn({ userCode: targetCode.toUpperCase() });
        const sorted = (res.data || []).sort(
          (a, b) => (b.createdAt?._seconds || 0) - (a.createdAt?._seconds || 0),
        );
        setExistingObjects(sorted);

        // --- NEW: AUTOFILL LOGIC FOR GUESTS ---
        // If they aren't logged in and have existing pieces, extract their info
        if (!currentUser && sorted.length > 0) {
          const latestObj = sorted[0];

          // Populate the state so the form autofills
          if (latestObj.name && latestObj.name !== "Guest") {
            setGuestName(latestObj.name);
          }
          if (latestObj.email) {
            setGuestEmail(latestObj.email);
          }
          if (latestObj.preferredLanguage) {
            setGuestLanguage(latestObj.preferredLanguage);
          }
        }
        // --------------------------------------

        setStep("selection");
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [currentUser],
  );

  useEffect(() => {
    fetchAbandoned();
    const initUser = async () => {
      if (currentUser) {
        try {
          const userRef = doc(db, "users", currentUser.uid);
          const snap = await getDoc(userRef);
          let code = snap.data()?.firingCode;

          if (!code) {
            code = Math.random().toString(36).substring(2, 6).toUpperCase();
            // CHANGED: Use setDoc with merge to prevent crashes if doc doesn't exist
            await setDoc(userRef, { firingCode: code }, { merge: true });
          }

          setUserCode(code);
          fetchPieces(code);
        } catch (err) {
          console.error("Failed to initialize user code:", err);
          setError(
            "Failed to generate your firing code. Please contact support.",
          );
        }
      }
    };
    initUser();
  }, [currentUser, fetchPieces, fetchAbandoned]);

  useEffect(() => {
    localStorage.setItem("userLanguage", lang);
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        profileDropdownRef.current &&
        !profileDropdownRef.current.contains(event.target)
      ) {
        setIsProfileDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.type && !file.type.startsWith("image/")) {
      setError(
        lang === "de"
          ? "Bitte wähle eine Bilddatei aus."
          : "Please select an image file.",
      );
      return;
    }
    setError("");
    setImageFile(file);
    setZoom(1);
    setCrop({ x: 0, y: 0 });
    setImagePreview(URL.createObjectURL(file));
  };

  const labels = {
    en: {
      title: "Firing Registration",
      lookupStep: "Enter your code",
      lookupDesc: "Enter your 4-character code to find your pieces.",
      codePlaceholder: "4-character code (e.g. A1B2)",
      namePlaceholder: "Full Name",
      emailPlaceholder: "Email Address",
      findExisting: "Search my pieces",
      registerDirectly: "Register new object",
      registerDirectlyDesc: "Start a fresh registration (Initial Bisque).",
      noExisting: "No objects found.",
      isThisYours: "Manage your pieces",
      glazeAction: "Move to Glaze firing",
      pickupAction: "Mark picked up",
      orRegisterNew: "add new object",
      takePhoto: "Open Camera / Select Photo",
      dragToCrop: "Drag to frame your object",
      submit: "Confirm Registration",
      successTitle: "All Set!",
      successText:
        "Your object is in the queue. We'll email you when it's ready!",
      goHome: "Back to Home",
      goProfile: "My Profile",
      or: "OR",
      processing: "Processing...",
      searching: "Finding your pieces...",
      back: "Back",
      codeTaken: "This code is already in use.",
      codeLength: "Code must be exactly 4 characters.",
      requiredFields: "Please fill out all fields.",
      tab_active: "Queued",
      tab_ready: "Ready",
      tab_done: "Done",
      adoptTitle: "adopt a piece",
      adoptDesc: "These pieces have been abandoned. Claim one for free!",
      claimAction: "claim piece",
      claimTitle: "Claim Piece",
      claimDesc: "Take ownership of this overdue piece.",
      claimConfirm: "Are you sure you want to claim this piece?",
      noAdopt: "No adoptable pieces right now.",
      emptyTab: "Currently no pieces.",
      status_bisque_pending: "In queue (bisque)",
      status_bisque_ready: "Ready to glaze",
      status_glaze_pending: "In queue (glaze)",
      status_glaze_ready: "Ready for pickup",
      status_broken: "Piece broken",
      status_done: "Archived",
      status_abandoned: "Adoptable",
    },
    de: {
      title: "Brenn-Registrierung",
      lookupStep: "Code eingeben",
      lookupDesc: "Gib deinen 4-stelligen Code ein, um deine Stücke zu finden.",
      codePlaceholder: "4-stelliger Code (z.B. A1B2)",
      namePlaceholder: "Vollständiger Name",
      emailPlaceholder: "E-Mail Adresse",
      findExisting: "Meine Stücke suchen",
      registerDirectly: "Neues Objekt registrieren",
      registerDirectlyDesc: "Beginne eine neue Registrierung (Schrühbrand).",
      noExisting: "Keine Stücke gefunden.",
      isThisYours: "Verwalte deine Objekte",
      glazeAction: "Zum Glasurbrand bewegen",
      pickupAction: "Als abgeholt markieren",
      orRegisterNew: "neues objekt registrieren",
      takePhoto: "Kamera öffnen / Foto wählen",
      dragToCrop: "Ziehe das Bild passend in den Rahmen",
      submit: "Registrierung bestätigen",
      successTitle: "Erledigt!",
      successText:
        "Dein Objekt ist in der Warteschlange. Wir melden uns per E-Mail!",
      goHome: "Zur Startseite",
      goProfile: "Mein Profil",
      or: "ODER",
      processing: "Verarbeitung...",
      searching: "Suche deine Stücke...",
      back: "Zurück",
      codeTaken: "Dieser Code ist bereits vergeben.",
      codeLength: "Der Code muss genau 4 Zeichen lang sein.",
      requiredFields: "Bitte fülle alle Felder aus.",
      tab_active: "Warteschlange",
      tab_ready: "Bereit",
      tab_done: "Fertig",
      adoptTitle: "stück adoptieren",
      adoptDesc: "Diese Stücke wurden verlassen. Adoptiere eines kostenlos!",
      claimAction: "adoptieren",
      claimTitle: "Stück adoptieren",
      claimDesc: "Übernimm dieses überfällige Stück.",
      claimConfirm: "Dieses Stück wirklich als dein eigenes übernehmen?",
      noAdopt: "Momentan keine adoptierbaren Stücke.",
      emptyTab: "Aktuell keine Stücke.",
      status_bisque_pending: "Warteschlange (Schrüh)",
      status_bisque_ready: "Bereit zum Glasieren",
      status_glaze_pending: "Warteschlange (Glasur)",
      status_glaze_ready: "Abholbereit",
      status_broken: "Stück kaputt",
      status_done: "Archiv",
      status_abandoned: "Adoptierbar",
    },
  }[lang];

  const handleLookup = (e) => {
    e.preventDefault();
    if (userCode.length !== 4) return setError(labels.codeLength);
    fetchPieces(userCode);
  };

  const handleMoveStage = async (objectId) => {
    setLoading(true);
    setError("");
    try {
      const moveFn = httpsCallable(getFunctions(), "moveToGlazeStage");
      await moveFn({ objectId, currentLang: lang });
      setSuccess(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleMarkPickedUp = async (objectId) => {
    setLoading(true);
    try {
      const updateFn = httpsCallable(getFunctions(), "updateFiringStatus");
      await updateFn({ objectId, newStatus: "done" });
      setSuccess(true);
    } catch (err) {
      try {
        await updateDoc(doc(db, "firings", objectId), {
          status: "done",
          updatedAt: serverTimestamp(),
        });
        setSuccess(true);
      } catch (e) {
        setError(e.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClaim = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const finalCode = currentUser ? userCode : claimCode.toUpperCase();
      const finalName = currentUser?.displayName || claimName || "Guest";
      const finalEmail = currentUser?.email || "";

      if (!finalCode || finalCode.length !== 4)
        throw new Error(labels.codeLength);

      await updateDoc(doc(db, "firings", claimingPiece.id), {
        status: claimingPiece.previousStatus || "pending",
        stage: claimingPiece.previousStage || claimingPiece.stage,
        userCode: finalCode,
        name: finalName,
        email: finalEmail,
        updatedAt: serverTimestamp(),
      });

      setClaimingPiece(null);
      await fetchPieces(finalCode);
      await fetchAbandoned();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleNewRegistration = async (e) => {
    e.preventDefault();
    if (!imagePreview || !croppedAreaPixels) return setError("Photo required.");
    setError("");

    const finalCode = userCode.toUpperCase();

    if (!finalCode || finalCode.length !== 4) {
      setLoading(false);
      return setError(labels.codeLength);
    }

    // 1. Resolve Identity
    const activeProfile =
      allProfiles.find((p) => p.id === selectedProfileId) || allProfiles[0];

    // Use sub-user email if it exists, otherwise use parent email
    const finalEmail =
      selectedProfileId !== "main" && activeProfile.email
        ? activeProfile.email
        : currentUser?.email || guestEmail;

    // Use the specific profile name
    const finalName =
      selectedProfileId !== "main"
        ? activeProfile.name
        : (userData?.firstName
            ? `${userData.firstName} ${userData.lastName || ""}`.trim()
            : currentUser?.displayName) ||
          guestName ||
          "Guest";

    setLoading(true);
    setLoadingStep(
      lang === "de" ? "Foto wird optimiert..." : "Optimizing photo...",
    );
    try {
      const croppedBlob = await getCroppedImg(imagePreview, croppedAreaPixels, {
        maxSize: 1000,
        quality: 0.78,
      });

      setLoadingStep(
        lang === "de" ? "Foto wird hochgeladen..." : "Uploading photo...",
      );
      const storageRef = ref(storage, `firings/${Date.now()}.jpg`);
      await uploadBytes(storageRef, croppedBlob, {
        contentType: "image/jpeg",
      });
      const imageUrl = await getDownloadURL(storageRef);

      setLoadingStep(
        lang === "de" ? "Wird gespeichert..." : "Saving registration...",
      );
      const registerFn = httpsCallable(getFunctions(), "registerFiringObject");
      await registerFn({
        email: finalEmail.toLowerCase(),
        name: finalName,
        userCode: finalCode,
        stage: "bisque",
        imageUrl,
        currentLang: currentUser ? lang : guestLanguage,
        preferredLanguage: currentUser
          ? userData?.preferredLanguage || lang
          : guestLanguage,
        profileId: selectedProfileId,
      });

      setSuccess(true);
    } catch (err) {
      setError(
        err?.message ||
          (lang === "de"
            ? "Upload fehlgeschlagen. Bitte versuche es erneut."
            : "Upload failed. Please try again."),
      );
    } finally {
      setLoading(false);
      setLoadingStep("");
    }
  };

  const resetModal = () => {
    setClaimingPiece(null);
    setSuccess(false);
    setImagePreview(null);
    setImageFile(null);
    setZoom(1);
    setError("");
  };

  const getStatusBadge = (obj) => {
    let key = "status_bisque_pending";
    let icon = <Clock size={12} />;
    let color = "#9960a8";

    if (obj.status === "broken") {
      key = "status_broken";
      icon = <AlertCircle size={12} />;
      color = "#c0392b";
    } else if (obj.status === "done") {
      key = "status_done";
      icon = <CheckCircle size={12} />;
      color = "#1c0700";
    } else if (obj.status === "abandoned") {
      key = "status_abandoned";
      icon = <AlertCircle size={12} />;
      color = "#c0392b";
    } else if (obj.status === "bisque_ready") {
      key = "status_bisque_ready";
      icon = <Package size={12} />;
      color = "#4e5f28";
    } else if (obj.status === "glaze_ready") {
      key = "status_glaze_ready";
      icon = <CheckCircle size={12} />;
      color = "#4e5f28";
    } else if (obj.stage === "glaze" && obj.status === "pending") {
      key = "status_glaze_pending";
      icon = <Flame size={12} />;
      color = "#4e5f28";
    }

    return (
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "5px",
          padding: "3px 10px",
          borderRadius: "100px",
          fontSize: "0.65rem",
          fontWeight: "800",
          backgroundColor: `${color}15`,
          color: color,
        }}
      >
        {icon} {labels[key]}
      </span>
    );
  };

  const categorized = useMemo(() => {
    return {
      active: existingObjects.filter((o) => o.status === "pending"),
      ready: existingObjects.filter(
        (o) => o.status === "bisque_ready" || o.status === "glaze_ready",
      ),
      done: existingObjects.filter(
        (o) => o.status === "done" || o.status === "broken",
      ),
    };
  }, [existingObjects]);

  const activeItems = categorized[activeTab] || [];

  const RegisterNewCard = () => (
    <div
      onClick={() => setStep("form")}
      style={{
        ...sectionStyle,
        cursor: loading ? "default" : "pointer",
        opacity: loading ? 0.6 : 1,
        display: "flex",
        flexDirection: "column",
        gap: "4px",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <PlusCircle size={22} color="#4e5f28" />
        <ArrowRight size={18} opacity={0.2} />
      </div>
      <h3
        style={{
          margin: 0,
          fontWeight: isMobile ? "600" : "700",
          fontSize: "1.1rem",
        }}
      >
        {labels.registerDirectly}
      </h3>
      <p
        style={{
          margin: 0,
          fontSize: "0.8rem",
          opacity: 0.5,
          fontWeight: "400",
        }}
      >
        {labels.registerDirectlyDesc}
      </p>
    </div>
  );

  const renderDivider = () => (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        margin: "2rem 0",
        color: "rgba(28,7,0,0.25)",
      }}
    >
      <div
        style={{ flex: 1, height: "1px", backgroundColor: "rgba(28,7,0,0.1)" }}
      />
      <span
        style={{
          padding: "0 15px",
          fontSize: "0.75rem",
          fontWeight: "900",
          letterSpacing: "1.5px",
        }}
      >
        {labels.or}
      </span>
      <div
        style={{ flex: 1, height: "1px", backgroundColor: "rgba(28,7,0,0.1)" }}
      />
    </div>
  );

  if (success) {
    return (
      <div style={containerStyle}>
        <Header
          currentLang={lang}
          setCurrentLang={setLang}
          isMenuOpen={isMenuOpen}
          onMenuToggle={setIsMenuOpen}
        />
        <div style={cardStyle}>
          <CheckCircle
            size={isMobile ? 50 : 70}
            color="#4e5f28"
            style={{ marginBottom: "1.5rem" }}
          />
          <h2
            style={{ ...titleStyle, fontSize: isMobile ? "2.2rem" : "3.2rem" }}
          >
            {labels.successTitle}
          </h2>
          <p
            style={{
              opacity: 0.7,
              lineHeight: 1.6,
              marginBottom: "2.5rem",
              fontSize: isMobile ? "0.95rem" : "1.1rem",
            }}
          >
            {labels.successText}
          </p>
          <div
            style={{ display: "flex", flexDirection: "column", gap: "12px" }}
          >
            <button
              onClick={() => {
                setSuccess(false);
                setStep("email");
                fetchPieces(userCode);
                fetchAbandoned();
              }}
              style={{
                ...primaryBtnStyle,
                backgroundColor: "#caaff3",
                color: "#1c0700",
              }}
            >
              <Home size={18} /> {labels.goHome}
            </button>
            {currentUser && (
              <button
                onClick={() => navigate("/profile")}
                style={primaryBtnStyle}
              >
                <UserIcon size={18} /> {labels.goProfile}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={containerStyle}>
      <Header
        currentLang={lang}
        setCurrentLang={setLang}
        isMenuOpen={isMenuOpen}
        onMenuToggle={setIsMenuOpen}
      />

      <div
        style={{
          maxWidth: "500px",
          margin: "0 auto",
          opacity: loading && currentUser && step === "email" ? 0.5 : 1,
        }}
      >
        <h1 style={titleStyle}>{labels.title}</h1>

        {loading && currentUser && step === "email" && (
          <div style={{ textAlign: "center", padding: "4rem 0" }}>
            <Loader2
              className="spinner"
              size={40}
              color="#caaff3"
              style={{ marginBottom: "1rem" }}
            />
            <p style={{ fontWeight: "600", opacity: 0.6 }}>
              {labels.searching}
            </p>
          </div>
        )}

        {/* STEP 1: LOOKUP GUEST VIEW */}
        {step === "email" && (!currentUser || !loading) && (
          <div style={{ display: "flex", flexDirection: "column" }}>
            {!currentUser && (
              <>
                <div style={sectionStyle}>
                  <label style={labelStyle}>{labels.lookupStep}</label>
                  <p
                    style={{
                      fontSize: "0.8rem",
                      opacity: 0.5,
                      marginBottom: "1.2rem",
                      fontWeight: "400",
                    }}
                  >
                    {labels.lookupDesc}
                  </p>
                  <form
                    onSubmit={handleLookup}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "10px",
                    }}
                  >
                    <input
                      type="text"
                      maxLength="4"
                      placeholder={labels.codePlaceholder}
                      value={userCode}
                      onChange={(e) =>
                        setUserCode(e.target.value.toUpperCase())
                      }
                      required
                      style={{ ...inputStyle, textTransform: "uppercase" }}
                    />
                    <button
                      type="submit"
                      disabled={loading}
                      style={{
                        ...primaryBtnStyle,
                        padding: "14px",
                        borderRadius: "14px",
                      }}
                    >
                      {loading ? (
                        <Loader2 className="spinner" size={18} />
                      ) : (
                        <Search size={18} />
                      )}
                      {loading ? labels.processing : labels.findExisting}
                    </button>
                  </form>
                </div>
                {renderDivider()}
              </>
            )}
            <RegisterNewCard />
          </div>
        )}

        {/* STEP 2: PIECES LIST / TABS */}
        {step === "selection" && (
          <div style={{ display: "flex", flexDirection: "column" }}>
            {!currentUser && (
              <button
                type="button"
                onClick={() => setStep("email")}
                style={{
                  background: "none",
                  border: "none",
                  color: "#1c0700",
                  opacity: 0.5,
                  marginBottom: "1.5rem",
                  display: "flex",
                  alignItems: "center",
                  gap: "5px",
                  cursor: "pointer",
                  fontSize: "0.9rem",
                  fontWeight: "600",
                }}
              >
                <ArrowLeft size={16} /> {labels.back}
              </button>
            )}

            <div style={tabNavContainer} className="hide-scrollbar">
              {["ready", "active", "done"].map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  style={{
                    ...tabBtnStyle,
                    backgroundColor:
                      activeTab === tab ? "#caaff3" : "transparent",
                  }}
                >
                  {labels[`tab_${tab}`]}
                  <span
                    style={{
                      ...badgeStyle,
                      backgroundColor:
                        activeTab === tab ? "#fffce3" : "rgba(28, 7, 0, 0.1)",
                    }}
                  >
                    {categorized[tab].length}
                  </span>
                </button>
              ))}
            </div>

            <div
              className="custom-scrollbar"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "12px",
                marginBottom: "1.5rem",
                maxHeight: activeItems.length > 3 ? "330px" : "auto",
                overflowY: activeItems.length > 3 ? "auto" : "visible",
                paddingRight: activeItems.length > 3 ? "10px" : "0",
              }}
            >
              {!userCode ? (
                <div style={{ textAlign: "center", padding: "1rem" }}>
                  <p
                    style={{
                      fontSize: "0.9rem",
                      opacity: 0.5,
                      fontStyle: "italic",
                    }}
                  >
                    Please return to search and enter your code.
                  </p>
                </div>
              ) : activeItems.length > 0 ? (
                activeItems.map((obj) => (
                  <div
                    key={obj.id}
                    style={{
                      ...objectCardStyle,
                      opacity:
                        obj.status === "done" || obj.status === "broken"
                          ? 0.6
                          : 1,
                    }}
                  >
                    <div style={imageWrapper}>
                      <img
                        src={obj.imageUrl}
                        style={thumbStyle}
                        alt="pottery"
                      />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "flex-start",
                          marginBottom: "6px",
                        }}
                      >
                        <div style={{ fontSize: "0.7rem", opacity: 0.5 }}>
                          {new Date(
                            obj.createdAt?._seconds * 1000,
                          ).toLocaleDateString()}
                        </div>
                        {getStatusBadge(obj)}
                      </div>

                      {obj.status === "bisque_ready" && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveStage(obj.id);
                          }}
                          disabled={loading}
                          style={actionButtonStyle("#caaff3", "#1c0700")}
                        >
                          {loading ? (
                            <Loader2 size={12} className="spinner" />
                          ) : (
                            <ArrowRight size={12} />
                          )}{" "}
                          {labels.glazeAction}
                        </button>
                      )}

                      {obj.status === "glaze_ready" && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMarkPickedUp(obj.id);
                          }}
                          disabled={loading}
                          style={actionButtonStyle("#4e5f28", "#fffce3")}
                        >
                          {loading ? (
                            <Loader2 size={12} className="spinner" />
                          ) : (
                            <CheckCircle size={12} />
                          )}{" "}
                          {labels.pickupAction}
                        </button>
                      )}

                      {obj.status !== "bisque_ready" &&
                        obj.status !== "glaze_ready" && (
                          <div
                            style={{
                              fontSize: "0.8rem",
                              opacity: 0.4,
                              display: "flex",
                              alignItems: "center",
                              gap: "5px",
                            }}
                          >
                            <User size={12} />{" "}
                            {currentUser?.displayName || obj.email}
                          </div>
                        )}
                    </div>
                  </div>
                ))
              ) : (
                <div
                  style={{
                    ...objectCardStyle,
                    justifyContent: "center",
                    padding: "2rem",
                    borderStyle: "dashed",
                    opacity: 0.6,
                    cursor: "default",
                  }}
                >
                  <p
                    style={{
                      margin: 0,
                      fontSize: "0.9rem",
                      fontStyle: "italic",
                      textAlign: "center",
                    }}
                  >
                    {labels.emptyTab}
                  </p>
                </div>
              )}
            </div>

            {currentUser && <RegisterNewCard />}
            {!currentUser && (
              <button onClick={() => setStep("form")} style={secondaryBtnStyle}>
                {labels.orRegisterNew}
              </button>
            )}
          </div>
        )}

        {/* SEPARATE ADOPT SECTION */}
        {step !== "email" && abandonedObjects.length > 0 && (
          <div style={{ marginTop: "3rem" }}>
            <h3
              style={{
                fontFamily: "Harmond-SemiBoldCondensed",
                fontSize: "1.5rem",
                color: "#1c0700",
                marginBottom: "0.5rem",
              }}
            >
              <Flame size={18} color="#caaff3" style={{ marginRight: "8px" }} />{" "}
              {labels.adoptTitle}
            </h3>
            <p
              style={{ fontSize: "0.8rem", opacity: 0.6, marginBottom: "1rem" }}
            >
              {labels.adoptDesc}
            </p>

            <div
              className="custom-scrollbar"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "12px",
                maxHeight: abandonedObjects.length > 3 ? "330px" : "auto",
                overflowY: abandonedObjects.length > 3 ? "auto" : "visible",
                paddingRight: abandonedObjects.length > 3 ? "10px" : "0",
              }}
            >
              {abandonedObjects.map((obj) => (
                <div key={obj.id} style={{ ...objectCardStyle }}>
                  <div style={imageWrapper}>
                    <img src={obj.imageUrl} style={thumbStyle} alt="pottery" />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        marginBottom: "6px",
                      }}
                    >
                      <div style={{ fontSize: "0.7rem", opacity: 0.5 }}>
                        {new Date(
                          obj.createdAt?._seconds * 1000,
                        ).toLocaleDateString()}
                      </div>
                      {getStatusBadge(obj)}
                    </div>
                    <button
                      onClick={() => setClaimingPiece(obj)}
                      disabled={loading}
                      style={actionButtonStyle("#9960a8", "#fffce3")}
                    >
                      {labels.claimAction}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* STEP 3: REGISTRATION FORM */}
        {step === "form" && (
          <form
            onSubmit={handleNewRegistration}
            style={{ marginTop: "1.5rem" }}
          >
            <button
              type="button"
              onClick={() => setStep(currentUser ? "selection" : "email")}
              style={{
                background: "none",
                border: "none",
                color: "#1c0700",
                opacity: 0.5,
                marginBottom: "1rem",
                display: "flex",
                alignItems: "center",
                gap: "5px",
                cursor: "pointer",
                fontSize: "0.9rem",
                fontWeight: "600",
              }}
            >
              <ArrowLeft size={16} /> {labels.back}
            </button>

            {/* CUSTOM Profile Selector for logged-in users with sub-users */}
            {currentUser && allProfiles.length > 1 && (
              <div
                style={{
                  ...sectionStyle,
                  marginBottom: "1rem",
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                }}
              >
                <label style={labelStyle}>
                  {lang === "de"
                    ? "Wem gehört dieses Stück?"
                    : "Who does this piece belong to?"}
                </label>

                {/* CUSTOM DROPDOWN */}
                <div style={{ position: "relative" }} ref={profileDropdownRef}>
                  <div
                    onClick={() =>
                      setIsProfileDropdownOpen(!isProfileDropdownOpen)
                    }
                    style={{
                      ...inputStyle,
                      backgroundColor: "rgba(255, 252, 227, 0.4)",
                      cursor: "pointer",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      userSelect: "none",
                    }}
                  >
                    <span>
                      {allProfiles.find((p) => p.id === selectedProfileId)
                        ?.name || "Select Profile"}
                    </span>
                    <ChevronDown
                      size={18}
                      style={{
                        opacity: 0.4,
                        color: "#1c0700",
                        transform: isProfileDropdownOpen
                          ? "rotate(180deg)"
                          : "rotate(0deg)",
                        transition: "transform 0.2s ease",
                      }}
                    />
                  </div>

                  {/* CUSTOM OPTIONS MENU */}
                  {isProfileDropdownOpen && (
                    <div
                      style={{
                        position: "absolute",
                        top: "100%",
                        left: 0,
                        right: 0,
                        marginTop: "8px",
                        backgroundColor: "#fffce3",
                        border: "1px solid rgba(202, 175, 243, 0.4)",
                        borderRadius: "12px",
                        boxShadow: "0 10px 25px rgba(28, 7, 0, 0.1)",
                        zIndex: 50,
                        overflow: "hidden",
                        display: "flex",
                        flexDirection: "column",
                        animation: "fadeIn 0.2s ease",
                      }}
                    >
                      {allProfiles.map((p) => {
                        const isSelected = selectedProfileId === p.id;
                        return (
                          <div
                            key={p.id}
                            onClick={() => {
                              setSelectedProfileId(p.id);
                              setIsProfileDropdownOpen(false);
                            }}
                            onMouseEnter={(e) => {
                              if (!isSelected)
                                e.currentTarget.style.backgroundColor =
                                  "rgba(28, 7, 0, 0.03)";
                            }}
                            onMouseLeave={(e) => {
                              if (!isSelected)
                                e.currentTarget.style.backgroundColor =
                                  "transparent";
                            }}
                            style={{
                              padding: "12px 14px",
                              cursor: "pointer",
                              backgroundColor: isSelected
                                ? "rgba(202, 175, 243, 0.2)"
                                : "transparent",
                              color: isSelected ? "#9960a8" : "#1c0700",
                              fontWeight: isSelected ? "bold" : "normal",
                              transition: "background-color 0.2s",
                              fontSize: "0.95rem",
                            }}
                          >
                            {p.name}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {!currentUser && (
              <div
                style={{
                  ...sectionStyle,
                  marginBottom: "1rem",
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                }}
              >
                <label style={labelStyle}>Guest Information</label>
                <input
                  type="text"
                  maxLength="4"
                  placeholder={labels.codePlaceholder}
                  value={userCode}
                  onChange={(e) => setUserCode(e.target.value.toUpperCase())}
                  required
                  style={{ ...inputStyle, textTransform: "uppercase" }}
                />
                <input
                  type="text"
                  placeholder={labels.namePlaceholder}
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  required
                  style={inputStyle}
                />
                <input
                  type="email"
                  placeholder={labels.emailPlaceholder}
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value.toLowerCase())}
                  required
                  style={inputStyle}
                />
                <AtelierSelect
                  value={guestLanguage}
                  onChange={(val) => setGuestLanguage(val)}
                  options={[
                    { value: "en", label: "English" },
                    { value: "de", label: "Deutsch" },
                  ]}
                />
              </div>
            )}

            <div style={sectionStyle}>
              <label style={labelStyle}>
                {imagePreview ? labels.dragToCrop : labels.takePhoto}
              </label>

              {imagePreview ? (
                <div
                  style={{
                    position: "relative",
                    borderRadius: "16px",
                    overflow: "hidden",
                    width: "100%",
                    aspectRatio: "1 / 1",
                    backgroundColor: "#1c0700",
                  }}
                >
                  <Cropper
                    image={imagePreview}
                    crop={crop}
                    zoom={zoom}
                    aspect={1}
                    onCropChange={setCrop}
                    onCropComplete={onCropComplete}
                    onZoomChange={setZoom}
                    style={{
                      containerStyle: { width: "100%", height: "100%" },
                    }}
                  />
                  {!loading && (
                    <button
                      type="button"
                      onClick={() => {
                        setImagePreview(null);
                        setImageFile(null);
                        setZoom(1);
                      }}
                      style={{ ...removeImgStyle, zIndex: 10 }}
                    >
                      <XCircle size={18} />
                    </button>
                  )}
                </div>
              ) : (
                <div
                  style={{
                    ...cameraBoxStyle,
                    cursor: "default",
                    padding: "1.5rem",
                    boxSizing: "border-box",
                    gap: "12px",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current.click()}
                    style={{
                      ...primaryBtnStyle,
                      width: "auto",
                      padding: "12px 22px",
                      fontSize: "0.95rem",
                    }}
                  >
                    <Camera size={20} />
                    {lang === "de" ? "Foto aufnehmen" : "Take Photo"}
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current.click()}
                    style={{
                      ...secondaryBtnStyle,
                      width: "auto",
                      marginTop: 0,
                      padding: "10px 20px",
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                    }}
                  >
                    <UploadCloud size={18} />
                    {lang === "de"
                      ? "Aus Galerie wählen"
                      : "Choose from Gallery"}
                  </button>
                </div>
              )}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                ref={cameraInputRef}
                style={{ display: "none" }}
                onChange={handleFileChange}
              />
              <input
                type="file"
                accept="image/*"
                ref={fileInputRef}
                style={{ display: "none" }}
                onChange={handleFileChange}
              />
            </div>

            <button
              type="submit"
              disabled={loading || !imagePreview}
              style={{
                ...primaryBtnStyle,
                opacity: loading || !imagePreview ? 0.8 : 1,
              }}
            >
              {loading ? (
                <Loader2 className="spinner" size={22} />
              ) : (
                <UploadCloud size={22} />
              )}
              {loading ? loadingStep || labels.processing : labels.submit}
            </button>
          </form>
        )}

        {/* CLAIM MODAL */}
        {claimingPiece && (
          <div style={modalOverlay} onClick={() => !loading && resetModal()}>
            <div style={modalContent} onClick={(e) => e.stopPropagation()}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "1.5rem",
                }}
              >
                <h3
                  style={{
                    margin: 0,
                    fontFamily: "Harmond-SemiBoldCondensed",
                    fontSize: "1.8rem",
                  }}
                >
                  {labels.claimTitle}
                </h3>
                <button
                  onClick={resetModal}
                  style={closeBtn}
                  disabled={loading}
                >
                  <XCircle />
                </button>
              </div>

              <form onSubmit={handleClaim}>
                <p style={{ opacity: 0.7, marginBottom: "1.5rem" }}>
                  {labels.claimDesc}
                </p>

                {!currentUser && (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "10px",
                      marginBottom: "1.5rem",
                    }}
                  >
                    <input
                      type="text"
                      maxLength="4"
                      placeholder={labels.codePlaceholder}
                      value={claimCode}
                      onChange={(e) =>
                        setClaimCode(e.target.value.toUpperCase())
                      }
                      required
                      style={{ ...inputStyle, textTransform: "uppercase" }}
                    />
                    <input
                      type="text"
                      placeholder={labels.namePlaceholder}
                      value={claimName}
                      onChange={(e) => setClaimName(e.target.value)}
                      required
                      style={inputStyle}
                    />
                  </div>
                )}
                {currentUser && (
                  <p
                    style={{
                      fontWeight: "bold",
                      marginBottom: "1.5rem",
                      color: "#4e5f28",
                    }}
                  >
                    {labels.claimConfirm}
                  </p>
                )}

                <button type="submit" disabled={loading} style={submitBtn}>
                  {loading ? (
                    <Loader2 className="spinner" size={20} />
                  ) : (
                    <CheckCircle size={20} />
                  )}
                  {loading ? labels.processing : labels.submit}
                </button>
              </form>
            </div>
          </div>
        )}

        {error && (
          <p
            style={{
              color: "#c0392b",
              textAlign: "center",
              marginTop: "1rem",
              fontWeight: "600",
            }}
          >
            {error}
          </p>
        )}
      </div>

      <style>{`.hide-scrollbar::-webkit-scrollbar { display: none; } .hide-scrollbar { -ms-overflow-style: none; scrollbar-width: none; } .custom-scrollbar::-webkit-scrollbar { width: 6px; } .custom-scrollbar::-webkit-scrollbar-track { background: rgba(28, 7, 0, 0.03); border-radius: 10px; } .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(202, 175, 243, 0.8); border-radius: 10px; } .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #9960a8; }`}</style>
    </div>
  );
}

// --- STYLES ---
const containerStyle = {
  minHeight: "100vh",
  backgroundColor: "#fdf8e1",
  padding: "100px 1.2rem 2rem",
  fontFamily: "Satoshi, sans-serif",
  color: "#1c0700",
};
const titleStyle = {
  fontFamily: "Harmond-SemiBoldCondensed",
  fontSize: "2.8rem",
  margin: "0 0 1.5rem 0",
  lineHeight: 1,
  textAlign: "center",
  fontWeight: "normal",
};
const labelStyle = {
  display: "block",
  fontWeight: "600",
  marginBottom: "0.5rem",
  fontSize: "0.95rem",
};
const sectionStyle = {
  backgroundColor: "#fdf8e1",
  padding: "1.2rem",
  borderRadius: "24px",
  border: "1px solid rgba(28,7,0,0.06)",
  marginBottom: "0.5rem",
};
const cardStyle = {
  textAlign: "center",
  backgroundColor: "#fdf8e1",
  padding: "2.5rem 1.5rem",
  borderRadius: "32px",
  border: "1px solid rgba(28,7,0,0.1)",
  maxWidth: "500px",
  margin: "0 auto",
};
const inputStyle = {
  width: "100%",
  padding: "14px",
  borderRadius: "12px",
  border: "1px solid rgba(28, 7, 0, 0.1)",
  backgroundColor: "#fffce3",
  fontSize: "1rem",
  boxSizing: "border-box",
  color: "#1c0700",
};
const primaryBtnStyle = {
  width: "100%",
  padding: "16px",
  backgroundColor: "#9960a8",
  color: "#fdf8e1",
  border: "none",
  borderRadius: "100px",
  fontSize: "1rem",
  fontWeight: "700",
  cursor: "pointer",
  display: "flex",
  justifyContent: "center",
  alignItems: "center",
  gap: "8px",
  transition: "all 0.2s ease",
};
const secondaryBtnStyle = {
  width: "100%",
  padding: "12px",
  background: "none",
  border: "1px solid rgba(153,96,168,0.2)",
  color: "#9960a8",
  borderRadius: "100px",
  marginTop: "1rem",
  cursor: "pointer",
  fontWeight: "600",
  fontSize: "0.85rem",
};
const objectCardStyle = {
  display: "flex",
  alignItems: "center",
  gap: "12px",
  padding: "10px",
  backgroundColor: "#fffce3",
  borderRadius: "14px",
  border: "1px solid rgba(202,175,243,0.2)",
  cursor: "pointer",
  transition: "all 0.2s ease",
  flexShrink: 0,
};
const cameraBoxStyle = {
  width: "100%",
  aspectRatio: "1 / 1",
  border: "2px dashed #caaff3",
  borderRadius: "16px",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: "8px",
  color: "#9960a8",
  fontWeight: "600",
  backgroundColor: "rgba(202,175,243,0.03)",
  cursor: "pointer",
};
const removeImgStyle = {
  position: "absolute",
  top: "10px",
  right: "10px",
  background: "rgba(0,0,0,0.5)",
  color: "#fffce3",
  border: "none",
  borderRadius: "50%",
  width: "30px",
  height: "30px",
  display: "grid",
  placeItems: "center",
  cursor: "pointer",
};
const tabNavContainer = {
  display: "flex",
  backgroundColor: "rgba(28, 7, 0, 0.04)",
  borderRadius: "100px",
  padding: "4px",
  gap: "4px",
  overflowX: "auto",
  marginBottom: "1.5rem",
};
const tabBtnStyle = {
  borderRadius: "100px",
  color: "#1c0700",
  padding: "8px 16px",
  display: "flex",
  alignItems: "center",
  gap: "8px",
  border: "none",
  cursor: "pointer",
  fontWeight: "800",
  fontSize: "0.75rem",
  transition: "all 0.2s",
};
const badgeStyle = {
  padding: "2px 8px",
  borderRadius: "10px",
  fontSize: "0.6rem",
  fontWeight: "900",
};
const imageWrapper = {
  width: "65px",
  height: "65px",
  borderRadius: "10px",
  overflow: "hidden",
  flexShrink: 0,
  backgroundColor: "rgba(28,7,0,0.03)",
};
const thumbStyle = { width: "100%", height: "100%", objectFit: "cover" };
const actionButtonStyle = (bg, text) => ({
  display: "flex",
  alignItems: "center",
  gap: "6px",
  backgroundColor: bg,
  color: text,
  border: "none",
  borderRadius: "100px",
  padding: "6px 12px",
  fontSize: "0.75rem",
  fontWeight: "800",
  cursor: "pointer",
  marginTop: "8px",
});
const modalOverlay = {
  position: "fixed",
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  backgroundColor: "rgba(28,7,0,0.6)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  zIndex: 10000,
  padding: "20px",
};
const modalContent = {
  backgroundColor: "#fffce3",
  padding: "2.5rem",
  borderRadius: "28px",
  width: "100%",
  maxWidth: "450px",
  color: "#1c0700",
};
const closeBtn = {
  background: "none",
  border: "none",
  cursor: "pointer",
  opacity: 0.5,
};
const submitBtn = {
  width: "100%",
  padding: "16px",
  backgroundColor: "#9960a8",
  color: "#fffce3",
  border: "none",
  borderRadius: "100px",
  fontSize: "1rem",
  fontWeight: "700",
  cursor: "pointer",
  display: "flex",
  justifyContent: "center",
  alignItems: "center",
  gap: "10px",
  marginTop: "1rem",
};
