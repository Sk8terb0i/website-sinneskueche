import React, { useState, useMemo, useEffect } from "react";
import { getFunctions, httpsCallable } from "firebase/functions";
import { db } from "../../firebase";
import { collection, query, where, getDocs } from "firebase/firestore";
import {
  Ticket,
  PlusCircle,
  Loader2,
  Info,
  X,
  Users,
  User,
} from "lucide-react";
import CreditHistoryCard from "./CreditHistoryCard";
import { planets } from "../../data/planets";

export default function PackStatusCard({
  currentUser,
  userData,
  currentLang,
  packCourses,
  t,
}) {
  const [isToppingUp, setIsToppingUp] = useState(null);
  const [selectedHistoryCourse, setSelectedHistoryCourse] = useState(null);
  const [showPackPicker, setShowPackPicker] = useState(null);
  const [viewingProfileId, setViewingProfileId] = useState("main");
  const [allHistory, setAllHistory] = useState([]);

  useEffect(() => {
    const fetchAllHistory = async () => {
      try {
        const q = query(
          collection(db, "credit_history"),
          where("userId", "==", currentUser.uid),
        );
        const snap = await getDocs(q);
        setAllHistory(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      } catch (err) {
        console.error("Error checking expirations:", err);
      }
    };
    if (currentUser?.uid) fetchAllHistory();
  }, [currentUser]);

  // Build the array of available profiles and their respective credits
  const allProfiles = useMemo(() => {
    const profiles = [
      {
        id: "main",
        // Show the user's first name, fallback to "Me" / "Ich" if missing
        name: userData?.firstName || (currentLang === "de" ? "Ich" : "Me"),
        credits: userData?.credits || {},
      },
    ];
    if (userData?.linkedProfiles) {
      userData.linkedProfiles.forEach((p) => {
        profiles.push({
          id: p.id,
          // Just show the sub-profile's first name
          name: p.firstName,
          credits: p.credits || {},
        });
      });
    }
    return profiles;
  }, [userData, currentLang]);

  const activeProfile =
    allProfiles.find((p) => p.id === viewingProfileId) || allProfiles[0];
  const activeCredits = activeProfile.credits || {};

  const creditExpirationInfo = useMemo(() => {
    const info = {};
    const cleanKey = (key) =>
      (key || "").replace(/\//g, "").toLowerCase().trim();
    const reverseMapping = {
      "pottery tuesdays": "pottery",
      "artistic vision": "artistic-vision",
      "get ink!": "get-ink",
      "vocal coaching": "singing",
      "extended voice lab": "extended-voice-lab",
      "performing words": "performing-words",
      "singing basics weekend": "singing-basics",
    };

    Object.keys(activeCredits).forEach((courseKey) => {
      const inputKey = cleanKey(courseKey);
      const targetId = reverseMapping[inputKey] || inputKey;
      const validKeys = new Set([inputKey, targetId]);
      for (const [legacy, id] of Object.entries(reverseMapping)) {
        if (id === targetId) validKeys.add(cleanKey(legacy));
      }

      let courseHistory = allHistory.filter((item) => {
        const matchesKey =
          validKeys.has(cleanKey(item.courseKey)) ||
          validKeys.has(cleanKey(item.coursePath));
        const matchesProfile =
          viewingProfileId === "main"
            ? !item.profileId || item.profileId === "main"
            : item.profileId === viewingProfileId;
        return matchesKey && matchesProfile;
      });

      // Sort oldest to newest for FIFO matching
      courseHistory.sort(
        (a, b) => (a.createdAt?.seconds || 0) - (b.createdAt?.seconds || 0),
      );

      let buckets = [];
      for (const item of courseHistory) {
        const amount = item.amount || 0;
        if (amount > 0) {
          const secs = item.createdAt?.seconds || 0;
          const createdAt = new Date(secs * 1000);
          const expiresAt = new Date(
            createdAt.getTime() + 365 * 24 * 60 * 60 * 1000,
          );
          buckets.push({ amount, remaining: amount, expiresAt });
        } else if (amount < 0) {
          let toDeduct = Math.abs(amount);
          for (let b of buckets) {
            if (b.remaining > 0) {
              if (b.remaining >= toDeduct) {
                b.remaining -= toDeduct;
                toDeduct = 0;
                break;
              } else {
                toDeduct -= b.remaining;
                b.remaining = 0;
              }
            }
          }
        }
      }

      const liveBalance = Math.max(
        0,
        parseFloat(activeCredits[courseKey]) || 0,
      );
      let totalBucketRemaining = buckets.reduce(
        (sum, b) => sum + b.remaining,
        0,
      );

      // If the history logs claim more credits exist than the actual profile balance,
      // it means an admin deleted credits in the past before history logs were implemented.
      // We retroactively trim the excess from the oldest buckets to match reality.
      if (totalBucketRemaining > liveBalance) {
        let excess = totalBucketRemaining - liveBalance;
        for (let b of buckets) {
          if (b.remaining > 0) {
            if (b.remaining >= excess) {
              b.remaining -= excess;
              excess = 0;
              break;
            } else {
              excess -= b.remaining;
              b.remaining = 0;
            }
          }
        }
      }

      const now = new Date();
      let expiredAmount = 0;
      let nextExpiring = null;

      for (let b of buckets) {
        if (b.remaining > 0) {
          if (b.expiresAt < now) {
            expiredAmount += b.remaining;
          } else {
            if (!nextExpiring || b.expiresAt < nextExpiring.expiresAt) {
              // Found a strictly sooner expiration bucket
              nextExpiring = {
                amount: b.amount,
                remaining: b.remaining,
                expiresAt: b.expiresAt,
              };
            } else if (
              nextExpiring &&
              b.expiresAt.toDateString() ===
                nextExpiring.expiresAt.toDateString()
            ) {
              nextExpiring.remaining += b.remaining;
            }
          }
        }
      }

      info[courseKey] = { expiredAmount, nextExpiring };
    });
    return info;
  }, [activeCredits, allHistory, viewingProfileId]);

  // Adjust display amounts dynamically based on FIFO expiration calculations
  const validCredits = Object.entries(activeCredits)
    .map(([key, amount]) => {
      const numericAmount = isNaN(parseFloat(amount)) ? 0 : parseFloat(amount);
      const expired = creditExpirationInfo[key]?.expiredAmount || 0;
      const displayAmount = Math.max(0, numericAmount - expired);
      return [key, displayAmount, creditExpirationInfo[key]?.nextExpiring];
    })
    .filter(([_, displayAmount]) => displayAmount > 0);

  const hasCredits = validCredits.length > 0;

  const resolveCourseId = (courseKey) => {
    const reverseMapping = {
      "pottery tuesdays": "pottery",
      "artistic vision": "artistic-vision",
      "get ink!": "get-ink",
      "vocal coaching": "singing",
      "extended voice lab": "extended-voice-lab",
      "performing words": "performing-words",
      "singing basics weekend": "singing-basics",
    };

    let targetId = reverseMapping[courseKey.toLowerCase()];

    if (!targetId) {
      const match = packCourses.find(
        (c) => c.courseName === courseKey || c.nameEn === courseKey,
      );
      if (match) targetId = match.id;
    }

    // Clean up any stray slashes if it falls back to the original key
    return targetId || courseKey.replace(/\//g, "");
  };

  const getCourseTitle = (key) => {
    // 1. Get the actual Firestore Document ID using your mapping function
    const targetDocId = resolveCourseId(key);

    // 2. Look up the course by its ID in the dynamic Firestore data
    const fromFirestore = packCourses.find((c) => c.id === targetDocId);

    if (fromFirestore) {
      return (
        fromFirestore[`name${currentLang === "en" ? "En" : "De"}`] ||
        fromFirestore.courseName
      );
    }

    // 3. Fallback to planets data if not found in Firestore
    const sanitizedKey = key.replace(/\//g, "");
    for (const planet of planets) {
      const course = planet.courses?.find(
        (c) => c.link === `/${sanitizedKey}` || c.text.en === key,
      );
      if (course) return course.text[currentLang];
    }

    return key;
  };

  const handleTopUp = async (courseTitleKey, specificPack = null) => {
    const targetDocId = resolveCourseId(courseTitleKey);
    const coursePricing = packCourses.find((c) => c.id === targetDocId);

    if (!coursePricing) {
      console.error("Pricing not found for:", targetDocId);
      return;
    }

    const packToBuy =
      specificPack || (coursePricing.packs ? coursePricing.packs[0] : null);

    setIsToppingUp(courseTitleKey);
    setShowPackPicker(null);

    try {
      const finalPrice = parseFloat(
        packToBuy ? packToBuy.price : coursePricing.priceFull,
      );
      const finalSize = parseInt(
        packToBuy ? packToBuy.size : coursePricing.packSize,
        10,
      );

      if (isNaN(finalPrice) || isNaN(finalSize)) {
        alert(
          currentLang === "de"
            ? "Paketpreise für diesen Kurs fehlen."
            : "Pack pricing is not configured for this course.",
        );
        setIsToppingUp(null);
        return;
      }

      const courseTitle = getCourseTitle(courseTitleKey);
      const packSummary = `${finalSize} Session Pack (${courseTitle})`;

      const functions = getFunctions();
      const createCheckout = httpsCallable(functions, "createStripeCheckout");
      const result = await createCheckout({
        mode: "pack",
        packPrice: finalPrice,
        packSize: finalSize,
        packSummary,
        coursePath: `/${targetDocId}`,
        selectedDates: [],
        currentLang,
        profileId: viewingProfileId,
        profileName: activeProfile.name,
        successUrl: `${window.location.origin}/success?session_id={CHECKOUT_SESSION_ID}&mode=pack&booked=false&packs=${encodeURIComponent(packSummary)}&netAdded=${finalSize}`,
        cancelUrl: window.location.href,
      });
      if (result.data?.url) window.location.assign(result.data.url);
    } catch (err) {
      console.error(err);
      setIsToppingUp(null);
    }
  };

  const onPlusClick = (courseKey) => {
    const targetDocId = resolveCourseId(courseKey);
    const coursePricing = packCourses.find((c) => c.id === targetDocId);

    if (!coursePricing) {
      console.error("Pricing not found for:", targetDocId);
      return;
    }

    if (coursePricing?.packs?.length > 1) {
      setShowPackPicker({ courseKey, packs: coursePricing.packs });
    } else {
      handleTopUp(courseKey);
    }
  };

  return (
    <div style={styles.container}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "1.2rem",
        }}
      >
        <h2 style={{ ...styles.sectionTitle, marginBottom: 0 }}>
          <Ticket size={22} color="#9960a8" /> {t.credits}
        </h2>

        {allProfiles.length > 1 && (
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <User size={16} color="#9960a8" />
            <select
              value={viewingProfileId}
              onChange={(e) => setViewingProfileId(e.target.value)}
              style={styles.profileSelect}
            >
              {allProfiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {!hasCredits ? (
        <div style={styles.emptyCard}>
          <p style={{ opacity: 0.5, margin: 0 }}>{t.noCredits}</p>
        </div>
      ) : (
        <div style={styles.creditsList}>
          {validCredits.map(([courseKey, displayAmount, nextExpiring]) => {
            const isPlural = displayAmount !== 1;
            const sessionLabel =
              currentLang === "de"
                ? isPlural
                  ? "Kredite"
                  : "Kredit"
                : isPlural
                  ? "sessions"
                  : "session";

            return (
              <div key={courseKey} style={styles.individualCard}>
                <div style={styles.contentSide}>
                  <div style={styles.creditsHeader}>
                    {/* FIX: Use the helper to show the pretty name */}
                    <span style={styles.creditsTitle}>
                      {getCourseTitle(courseKey)}
                    </span>
                  </div>

                  <div style={styles.creditsBalanceRow}>
                    <span style={styles.creditsNumber}>{displayAmount}</span>
                    <span style={styles.creditsLabel}>
                      {sessionLabel} {t.remaining}
                    </span>
                  </div>

                  {nextExpiring && (
                    <p
                      style={{
                        margin: "6px 0 0 0",
                        fontSize: "0.75rem",
                        color: "#9960a8",
                        fontWeight: "700",
                        lineHeight: "1.3",
                      }}
                    >
                      {currentLang === "de"
                        ? `${nextExpiring.remaining} ${nextExpiring.remaining === 1 ? "Guthaben verfällt" : "Guthaben verfallen"} am ${nextExpiring.expiresAt.toLocaleDateString("de-DE", { day: "2-digit", month: "short", year: "numeric" })}, wenn nicht genutzt.`
                        : `${nextExpiring.remaining} ${nextExpiring.remaining === 1 ? "credit" : "credits"} will expire on ${nextExpiring.expiresAt.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })} if not used.`}
                    </p>
                  )}
                </div>

                <div style={styles.actionPod}>
                  <button
                    onClick={() => setSelectedHistoryCourse(courseKey)}
                    style={styles.infoActionBtn}
                  >
                    <Info size={20} />
                  </button>
                  <div style={styles.actionDivider} />
                  <button
                    onClick={() => onPlusClick(courseKey)}
                    disabled={isToppingUp !== null}
                    style={styles.topUpBtn}
                  >
                    {isToppingUp === courseKey ? (
                      <Loader2 size={22} className="spinner" color="#4e5f28" />
                    ) : (
                      <PlusCircle size={22} color="#4e5f28" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* PACK PICKER MODAL */}
      {showPackPicker && (
        <div
          style={styles.modalOverlay}
          onClick={() => setShowPackPicker(null)}
        >
          <div
            style={{ ...styles.modalContent, padding: "1.5rem" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                marginBottom: "1.2rem",
                alignItems: "center",
              }}
            >
              <div>
                <h3
                  style={{
                    ...styles.creditsTitle,
                    fontSize: "1.4rem",
                    marginBottom: "4px",
                  }}
                >
                  {t.buyPack}
                </h3>
                {/* Clear indicator of who the credits are for */}
                <p
                  style={{
                    margin: 0,
                    fontSize: "0.8rem",
                    color: "#4e5f28",
                    fontWeight: "800",
                    textTransform: "uppercase",
                    letterSpacing: "0.5px",
                  }}
                >
                  {currentLang === "de" ? "Zuweisung an: " : "Assigning to: "}{" "}
                  {activeProfile.name}
                </p>
              </div>
              <button
                onClick={() => setShowPackPicker(null)}
                style={styles.iconOnlyBtn}
              >
                <X size={24} color="#1c0700" />
              </button>
            </div>
            <div
              style={{ display: "flex", flexDirection: "column", gap: "12px" }}
            >
              {showPackPicker.packs.map((p, idx) => (
                <button
                  key={idx}
                  onClick={() => handleTopUp(showPackPicker.courseKey, p)}
                  style={styles.packOptionBtn}
                >
                  <span style={{ fontWeight: "700" }}>
                    {p.size} {currentLang === "de" ? "Paket" : "Pack"}
                  </span>
                  <span style={{ opacity: 0.8 }}>{p.price} CHF</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {selectedHistoryCourse && (
        <div
          style={styles.modalOverlay}
          onClick={() => setSelectedHistoryCourse(null)}
        >
          <div style={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <CreditHistoryCard
              userId={currentUser.uid}
              courseKey={selectedHistoryCourse}
              currentLang={currentLang}
              profileId={viewingProfileId}
              t={{
                ...t,
                historyTitle: `${getCourseTitle(selectedHistoryCourse)} ${t.credits}`,
              }}
            />
            <button
              onClick={() => setSelectedHistoryCourse(null)}
              style={styles.closeBtn}
            >
              {currentLang === "en" ? "Close" : "Schliessen"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const styles = {
  container: { width: "100%", boxSizing: "border-box" },
  sectionTitle: {
    fontFamily: "Harmond-SemiBoldCondensed",
    fontSize: "1.5rem",
    color: "#1c0700",
    marginTop: 0,
    marginBottom: "1.2rem",
    display: "flex",
    alignItems: "center",
    gap: "12px",
    opacity: 0.8,
  },
  profileSelect: {
    padding: "8px 12px",
    borderRadius: "12px",
    border: "1px solid rgba(28, 7, 0, 0.1)",
    background: "#fffce3",
    color: "#1c0700",
    fontFamily: "Satoshi",
    fontWeight: "normal",
    fontSize: "0.9rem",
    width: "auto",
    boxSizing: "border-box",
    outline: "none",
    cursor: "pointer",
  },
  emptyCard: {
    padding: "2rem",
    backgroundColor: "rgba(153, 96, 168, 0.05)",
    borderRadius: "24px",
    border: "1px dashed rgba(153, 96, 168, 0.2)",
    textAlign: "center",
  },
  creditsList: { display: "flex", flexDirection: "column", gap: "1rem" },
  individualCard: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(153, 96, 168, 0.08)",
    padding: "1.2rem 1.5rem",
    borderRadius: "24px",
    border: "1px solid rgba(153, 96, 168, 0.12)",
  },
  contentSide: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    flex: 1,
  },
  creditsHeader: {
    display: "flex",
    alignItems: "center",
  },
  creditsTitle: {
    fontFamily: "Harmond-SemiBoldCondensed",
    fontSize: "1.2rem",
    color: "#1c0700",
    lineHeight: 1.2,
  },
  creditsBalanceRow: {
    display: "flex",
    alignItems: "baseline",
    gap: "6px",
  },
  creditsNumber: {
    fontFamily: "Satoshi",
    fontWeight: "900",
    fontSize: "2.4rem",
    color: "#4e5f28",
    lineHeight: 1,
  },
  creditsLabel: {
    fontFamily: "Satoshi",
    fontSize: "0.85rem",
    color: "#1c0700",
    opacity: 0.6,
    fontWeight: "700",
    transform: "translateY(-2px)",
  },
  actionPod: {
    display: "flex",
    alignItems: "center",
    backgroundColor: "#fdf8e1",
    borderRadius: "16px",
    border: "1px solid rgba(28, 7, 0, 0.1)",
    padding: "4px",
    marginLeft: "15px",
  },
  actionDivider: {
    width: "1px",
    height: "20px",
    backgroundColor: "rgba(28, 7, 0, 0.1)",
    margin: "0 4px",
  },
  topUpBtn: {
    background: "none",
    border: "none",
    cursor: "pointer",
    padding: "10px",
    display: "flex",
    alignItems: "center",
  },
  infoActionBtn: {
    background: "none",
    border: "none",
    cursor: "pointer",
    color: "#9960a8",
    opacity: 0.8,
    padding: "10px",
    display: "flex",
    alignItems: "center",
  },
  modalOverlay: {
    position: "fixed",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(28, 7, 0, 0.4)",
    backdropFilter: "blur(6px)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2000,
    padding: "20px",
  },
  modalContent: {
    backgroundColor: "#fffce3",
    borderRadius: "28px",
    maxWidth: "420px",
    width: "100%",
    maxHeight: "85vh",
    overflowY: "auto",
    position: "relative",
    display: "flex",
    flexDirection: "column",
    boxShadow: "0 20px 40px rgba(0,0,0,0.1)",
  },
  packOptionBtn: {
    padding: "16px",
    borderRadius: "16px",
    border: "1px solid rgba(153, 96, 168, 0.2)",
    background: "#fdf8e1",
    cursor: "pointer",
    fontFamily: "Satoshi",
    fontSize: "1rem",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    transition: "transform 0.1s ease",
    color: "#1c0700",
  },
  iconOnlyBtn: {
    background: "none",
    border: "none",
    cursor: "pointer",
    padding: "4px",
    display: "flex",
    alignItems: "center",
  },
  closeBtn: {
    margin: "0 1.5rem 1.5rem 1.5rem",
    padding: "14px",
    borderRadius: "14px",
    border: "1px solid rgba(28, 7, 0, 0.1)",
    backgroundColor: "#fdf8e1",
    cursor: "pointer",
    fontFamily: "Satoshi",
    fontWeight: "bold",
  },
};
