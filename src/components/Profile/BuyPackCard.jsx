import React, { useState, useMemo } from "react";
import { getFunctions, httpsCallable } from "firebase/functions";
import {
  ShoppingBag,
  Loader2,
  User,
  PlusCircle,
  XCircle,
  Ticket,
  CheckCircle,
} from "lucide-react";
import { collection, query, where, getDocs } from "firebase/firestore";
import { db } from "../../firebase";
import AtelierSelect from "../UI/AtelierSelect";
import { useDialog } from "../../contexts/DialogContext";
import { useIsMobile } from "../../hooks/useIsMobile";

export default function BuyPackCard({ packCourses, currentLang, t, userData }) {
  const { showAlert } = useDialog();
  const isMobile = useIsMobile(768);
  const isNarrow = useIsMobile(480);

  const [selectedCoursePack, setSelectedCoursePack] = useState("");
  const [cart, setCart] = useState([]);
  const [selectedProfileId, setSelectedProfileId] = useState("main");
  const [giftRecipient, setGiftRecipient] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);

  const [isCodeExpanded, setIsCodeExpanded] = useState(false);
  const [codeInput, setCodeInput] = useState("");
  const [activePromo, setActivePromo] = useState(null);
  const [codeStatus, setCodeStatus] = useState({ loading: false, error: "" });

  const allProfiles = useMemo(() => {
    const profiles = [
      { id: "main", name: currentLang === "de" ? "Mich" : "Me" },
      {
        id: "gift",
        name: currentLang === "en" ? "Buy as a Gift" : "Als Geschenk kaufen",
        isGift: true,
      },
    ];
    if (userData?.linkedProfiles) {
      userData.linkedProfiles.forEach((p) => {
        profiles.push({ id: p.id, name: `${p.firstName} ${p.lastName}` });
      });
    }
    return profiles;
  }, [userData, currentLang]);

  const courseSelectGroups = useMemo(() => {
    const isGiftMode = selectedProfileId === "gift";
    const grouped = {};

    packCourses.forEach((courseDoc) => {
      const hasMultiPacks = courseDoc.hasPack && courseDoc.packs?.length > 0;
      const singlePrice = parseFloat(courseDoc.priceSingle || 0);
      const canShowSingleGift = isGiftMode && singlePrice > 0;

      if (!hasMultiPacks && !canShowSingleGift) return;

      const dynamicCourseName =
        courseDoc[`name${currentLang === "en" ? "En" : "De"}`] ||
        courseDoc.courseName ||
        courseDoc.id;

      if (!grouped[dynamicCourseName]) grouped[dynamicCourseName] = [];

      if (canShowSingleGift) {
        grouped[dynamicCourseName].push({
          value: `${courseDoc.id}|single`,
          label: `1 ${currentLang === "de" ? "Einzeltermin (Geschenk)" : "Single Session (Gift)"} · ${dynamicCourseName} · ${singlePrice} CHF`,
        });
      }

      if (hasMultiPacks) {
        (courseDoc.packs || []).forEach((p) => {
          grouped[dynamicCourseName].push({
            value: `${courseDoc.id}|${p.size}`,
            label: `${p.size} ${currentLang === "de" ? "Paket" : "Pack"} · ${dynamicCourseName} · ${p.price} CHF`,
          });
        });
      }
    });

    return Object.entries(grouped).map(([label, options]) => ({
      label,
      options,
    }));
  }, [packCourses, selectedProfileId, currentLang]);

  const handleProfileChange = (newProfileId) => {
    setSelectedProfileId(newProfileId);
    if (newProfileId !== "gift" && selectedCoursePack.endsWith("|single")) {
      setSelectedCoursePack("");
    }
  };

  const handleAddToCart = () => {
    if (!selectedCoursePack) return;
    const [courseId, packSize] = selectedCoursePack.split("|");
    const course = packCourses.find((c) => c.id === courseId);
    if (!course) return;

    const isSingle = packSize === "single";
    const packIdx = isSingle
      ? "single"
      : course?.packs?.findIndex((p) => String(p.size) === String(packSize));
    const pack = isSingle
      ? { size: 1, price: parseFloat(course.priceSingle || 0) }
      : course?.packs?.[packIdx];
    const targetProfile = allProfiles.find((p) => p.id === selectedProfileId);

    if (course && pack) {
      setCart((prev) => [
        ...prev,
        {
          id: Date.now() + Math.random(),
          course,
          pack,
          packIdx,
          isSingleEntry: isSingle,
          profileId: selectedProfileId,
          profileName: targetProfile?.name || "Unknown",
          isGift: selectedProfileId === "gift",
          recipientName: giftRecipient,
        },
      ]);
      setGiftRecipient("");
    }
  };

  const handleRemoveFromCart = (id) => {
    setCart((prev) => prev.filter((item) => item.id !== id));
  };

  let basePrice = cart.reduce(
    (sum, item) => sum + parseFloat(item.pack.price),
    0,
  );
  let totalPrice = basePrice;
  let discountAmount = 0;

  if (activePromo) {
    const promoApplyTo = activePromo.applyTo || "both";
    const promoAppliesToPack =
      promoApplyTo === "both" || promoApplyTo === "pack";

    if (promoAppliesToPack) {
      if (activePromo.discountType === "percent") {
        discountAmount = basePrice * (activePromo.discountValue / 100);
      } else if (activePromo.discountType === "free") {
        discountAmount = basePrice;
      } else if (activePromo.discountType === "amount") {
        discountAmount = parseFloat(activePromo.discountValue || 0);
      }
      totalPrice = Math.max(0, basePrice - discountAmount);
    }
  }

  const handleApplyCode = async () => {
    if (!codeInput.trim()) return;
    setCodeStatus({ loading: true, error: "" });
    setActivePromo(null);

    const upperCode = codeInput.trim().toUpperCase();

    try {
      const promoQ = query(
        collection(db, "promo_codes"),
        where("code", "==", upperCode),
      );
      const promoSnap = await getDocs(promoQ);

      if (!promoSnap.empty) {
        const promoData = promoSnap.docs[0].data();

        if (
          promoData.limitType === "uses" &&
          promoData.timesUsed >= promoData.maxUses
        ) {
          setCodeStatus({
            loading: false,
            error:
              currentLang === "en"
                ? "This code has reached its usage limit."
                : "Dieser Code hat sein Nutzungslimit erreicht.",
          });
          return;
        }

        setActivePromo(promoData);
        setCodeStatus({ loading: false, error: "" });
        return;
      }

      setCodeStatus({
        loading: false,
        error: currentLang === "en" ? "Invalid code." : "Ungültiger Code.",
      });
    } catch (err) {
      console.error(err);
      setCodeStatus({
        loading: false,
        error:
          currentLang === "en"
            ? "Error verifying code."
            : "Fehler bei der Code-Prüfung.",
      });
    }
  };

  const handleBuy = async () => {
    if (cart.length === 0) return;
    setIsProcessing(true);
    const functions = getFunctions();
    const createCheckout = httpsCallable(functions, "createStripeCheckout");

    try {
      let giftCodes = [];
      let giftNames = [];

      const modifiedSize = cart.map((item) => {
        if (item.isGift) {
          const code = Math.random()
            .toString(36)
            .substring(2, 10)
            .toUpperCase();
          giftCodes.push(code);
          giftNames.push(
            encodeURIComponent(
              item.recipientName ||
                (currentLang === "en" ? "Someone" : "Jemanden"),
            ),
          );
          return {
            link: `/${item.course.id}`,
            packIdx: item.packIdx,
            isSingleEntry: !!item.isSingleEntry,
            profileId: "guest",
            isGift: true,
            giftCode: code,
            recipientName:
              item.recipientName ||
              (currentLang === "en" ? "Someone" : "Jemanden"),
          };
        }
        return {
          link: `/${item.course.id}`,
          packIdx: item.packIdx,
          profileId: item.profileId,
          isGift: false,
          recipientName: "",
        };
      });

      const packSummary = cart
        .map((item) => {
          const cName =
            item.course[`name${currentLang === "en" ? "En" : "De"}`] ||
            item.course.courseName;
          let suffix = "";
          if (item.isGift) {
            suffix = ` [GIFT for ${item.recipientName || (currentLang === "en" ? "Someone" : "Jemanden")}]`;
          } else if (item.profileId !== "main" && item.profileId !== "guest") {
            suffix = ` [SUB-PROFILE]`;
          }
          return item.isSingleEntry
            ? `1 Session (${cName})${suffix}`
            : `${item.pack.size} Session Pack (${cName})${suffix}`;
        })
        .join(" + ");

      const result = await createCheckout({
        mode: "pack",
        packPrice: totalPrice,
        promoCode: activePromo ? activePromo.code : null,
        packSize: JSON.stringify(modifiedSize),
        packSummary: packSummary,
        coursePath: `/${cart[0].course.id}`,
        selectedDates: [],
        currentLang: currentLang,
        profileId: "main",
        profileName: userData?.firstName || "Main User",
        successUrl: `${window.location.origin}/success?session_id={CHECKOUT_SESSION_ID}&mode=pack&booked=false&packs=${encodeURIComponent(packSummary)}${giftCodes.length > 0 ? `&giftCodes=${giftCodes.join(",")}&giftNames=${giftNames.join(",")}` : ""}`,
        cancelUrl: window.location.href,
      });

      if (result.data?.url) window.location.assign(result.data.url);
    } catch (err) {
      console.error(err);
      setIsProcessing(false);
      await showAlert(
        currentLang === "de"
          ? "Zahlung fehlgeschlagen. Bitte versuche es erneut."
          : "Checkout failed. Please try again.",
        { isDanger: true },
      );
    }
  };

  return (
    <div style={styles.card(isMobile)}>
      <h3 style={styles.cardTitle}>
        <ShoppingBag size={20} /> {t.buyPack}
      </h3>

      {allProfiles.length > 1 && (
        <div
          style={{
            marginBottom: "1rem",
            display: "flex",
            alignItems: "center",
            gap: "10px",
          }}
        >
          <User size={16} color="#9960a8" style={{ flexShrink: 0 }} />
          <AtelierSelect
            value={selectedProfileId}
            onChange={handleProfileChange}
            options={allProfiles.map((p) => ({
              value: p.id,
              label: `${currentLang === "de" ? "Für: " : "For: "}${p.name}`,
            }))}
          />
        </div>
      )}

      {selectedProfileId === "gift" && (
        <input
          type="text"
          placeholder={
            currentLang === "en" ? "Recipient Name" : "Name des Beschenkten"
          }
          value={giftRecipient}
          onChange={(e) => setGiftRecipient(e.target.value)}
          style={{ ...styles.input, marginBottom: "1rem" }}
        />
      )}

      <div style={styles.row(isNarrow)}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <AtelierSelect
            value={selectedCoursePack}
            onChange={(val) => setSelectedCoursePack(val)}
            groups={courseSelectGroups}
            placeholder={t.selectCourse || "Select a course"}
          />
        </div>
        <button
          onClick={handleAddToCart}
          disabled={
            !selectedCoursePack ||
            (selectedProfileId === "gift" && !giftRecipient.trim())
          }
          style={{
            ...styles.addBtn,
            opacity:
              !selectedCoursePack ||
              (selectedProfileId === "gift" && !giftRecipient.trim())
                ? 0.5
                : 1,
          }}
        >
          <PlusCircle size={20} />
          {currentLang === "en" ? "Add" : "Hinzufügen"}
        </button>
      </div>

      {cart.length > 0 && (
        <div style={styles.cartContainer}>
          <h4 style={styles.cartTitle}>
            {currentLang === "en" ? "Selected Items" : "Auswahl"}
          </h4>
          <div style={styles.cartList}>
            {cart.map((item) => {
              const cName =
                item.course[`name${currentLang === "en" ? "En" : "De"}`] ||
                item.course.courseName;
              return (
                <div key={item.id} style={styles.cartItem}>
                  <div style={styles.cartItemTop}>
                    <span style={styles.cartItemName}>
                      {item.isSingleEntry
                        ? `${currentLang === "en" ? "1 Session" : "1 Einzeltermin"} - ${cName}`
                        : `${item.pack.size} Session Pack - ${cName}`}
                    </span>
                    <button
                      onClick={() => handleRemoveFromCart(item.id)}
                      style={styles.removeBtn}
                    >
                      <XCircle size={18} />
                    </button>
                  </div>
                  <div style={styles.cartItemDetails}>
                    <span>
                      {currentLang === "en" ? "For:" : "Für:"}{" "}
                      {item.isGift
                        ? `${currentLang === "en" ? "Gift" : "Geschenk"} (${item.recipientName})`
                        : item.profileName}
                    </span>
                    <span>{item.pack.price} CHF</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div
            style={{
              backgroundColor: "rgba(202, 175, 243, 0.1)",
              padding: "12px",
              borderRadius: "12px",
              border: "1px dashed rgba(202, 175, 243, 0.4)",
              marginTop: "1rem",
            }}
          >
            {!isCodeExpanded && !activePromo ? (
              <button
                onClick={() => setIsCodeExpanded(true)}
                style={{
                  background: "none",
                  border: "none",
                  color: "#9960a8",
                  cursor: "pointer",
                  fontSize: "0.85rem",
                  padding: 0,
                  fontWeight: "bold",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                <Ticket size={16} />{" "}
                {currentLang === "en" ? "Add Promo Code" : "Code hinzufügen"}
              </button>
            ) : (
              <div
                style={{ display: "flex", flexDirection: "column", gap: "6px" }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <label
                    style={{
                      fontSize: "0.75rem",
                      fontWeight: "bold",
                      color: "#9960a8",
                      textTransform: "uppercase",
                    }}
                  >
                    {currentLang === "en" ? "Enter Code" : "Code eingeben"}
                  </label>
                  <button
                    onClick={() => {
                      setIsCodeExpanded(false);
                      setCodeInput("");
                      setActivePromo(null);
                      setCodeStatus({ loading: false, error: "" });
                    }}
                    style={{
                      background: "none",
                      border: "none",
                      color: "#1c0700",
                      opacity: 0.5,
                      fontSize: "0.7rem",
                      cursor: "pointer",
                      textDecoration: "underline",
                    }}
                  >
                    {currentLang === "en" ? "Remove" : "Entfernen"}
                  </button>
                </div>
                <div style={{ display: "flex", gap: "8px" }}>
                  <input
                    type="text"
                    placeholder="e.g. SUMMER24"
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        !activePromo &&
                        !codeStatus.loading &&
                        codeInput.trim()
                      ) {
                        e.preventDefault();
                        handleApplyCode();
                      }
                    }}
                    disabled={activePromo}
                    style={{
                      padding: "10px 12px",
                      borderRadius: "12px",
                      border: "1px solid rgba(28,7,0,0.1)",
                      background: activePromo
                        ? "rgba(78, 95, 40, 0.05)"
                        : "#fdf8e1",
                      flex: 1,
                      fontFamily: "Satoshi",
                      outline: "none",
                      fontSize: "1rem",
                    }}
                  />
                  {!activePromo && (
                    <button
                      onClick={handleApplyCode}
                      disabled={codeStatus.loading || !codeInput}
                      style={{
                        padding: "0 15px",
                        backgroundColor: "#9960a8",
                        color: "#fdf8e1",
                        border: "none",
                        borderRadius: "12px",
                        fontWeight: "bold",
                        cursor: "pointer",
                      }}
                    >
                      {codeStatus.loading ? (
                        <Loader2 size={16} className="spinner" />
                      ) : currentLang === "en" ? (
                        "Apply"
                      ) : (
                        "Anwenden"
                      )}
                    </button>
                  )}
                </div>
                {activePromo && (
                  <p
                    style={{
                      fontSize: "0.75rem",
                      color: "#4e5f28",
                      marginTop: "4px",
                      fontWeight: "bold",
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                    }}
                  >
                    <CheckCircle size={14} />{" "}
                    {currentLang === "en"
                      ? `Promo applied: ${activePromo.discountValue}${activePromo.discountType === "percent" ? "% OFF" : " CHF DISCOUNT"}`
                      : `Promo angewendet: ${activePromo.discountValue}${activePromo.discountType === "percent" ? "% RABATT" : " CHF RABATT"}`}
                  </p>
                )}
                {codeStatus.error && (
                  <p
                    style={{
                      fontSize: "0.75rem",
                      color: "#c0392b",
                      marginTop: "4px",
                      fontWeight: "bold",
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                    }}
                  >
                    <XCircle size={14} /> {codeStatus.error}
                  </p>
                )}
              </div>
            )}
          </div>

          {discountAmount > 0 && (
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                marginTop: "1rem",
                fontSize: "0.9rem",
                fontWeight: "700",
                color: "#c0392b",
              }}
            >
              <span>{currentLang === "en" ? "Discount:" : "Rabatt:"}</span>
              <span>
                -{" "}
                {Number.isInteger(discountAmount)
                  ? discountAmount
                  : discountAmount.toFixed(2)}{" "}
                CHF
              </span>
            </div>
          )}
          <div
            style={{
              ...styles.totalRow,
              marginTop: discountAmount > 0 ? "0.5rem" : "1rem",
            }}
          >
            <span>Total:</span>
            <span>
              {Number.isInteger(totalPrice)
                ? totalPrice
                : totalPrice.toFixed(2)}{" "}
              CHF
            </span>
          </div>
          <button
            onClick={handleBuy}
            disabled={isProcessing}
            style={{
              ...styles.buyBtn(isNarrow),
              opacity: isProcessing ? 0.7 : 1,
              marginTop: "1rem",
              width: "100%",
            }}
          >
            {isProcessing ? (
              <Loader2 className="spinner" size={18} />
            ) : (
              `${currentLang === "en" ? "Checkout" : "Kaufen"} (${Number.isInteger(totalPrice) ? totalPrice : totalPrice.toFixed(2)} CHF)`
            )}
          </button>
        </div>
      )}
    </div>
  );
}

const styles = {
  card: (isMobile) => ({
    background: "#fdf8e1",
    padding: isMobile ? "1.5rem" : "2rem",
    borderRadius: "24px",
    border: "1px solid rgba(28, 7, 0, 0.08)",
    width: "100%",
    boxSizing: "border-box",
  }),
  cardTitle: {
    fontFamily: "Harmond-SemiBoldCondensed",
    fontSize: "1.8rem",
    marginTop: 0,
    marginBottom: "1.5rem",
    display: "flex",
    alignItems: "center",
    gap: "10px",
  },
  row: (isNarrow) => ({
    display: "flex",
    gap: "12px",
    flexDirection: isNarrow ? "column" : "row",
    width: "100%",
  }),
  input: {
    padding: "12px 14px",
    borderRadius: "12px",
    border: "1px solid rgba(28,7,0,0.12)",
    background: "#fdf8e1",
    fontFamily: "Satoshi",
    fontSize: "1rem",
    width: "100%",
    boxSizing: "border-box",
    outline: "none",
    color: "#1c0700",
  },
  buyBtn: (isNarrow) => ({
    padding: "12px 24px",
    borderRadius: "100px",
    border: "none",
    background: "#9960a8",
    color: "#fff",
    fontWeight: "bold",
    cursor: "pointer",
    width: isNarrow ? "100%" : "auto",
    transition: "opacity 0.2s",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
  }),
  addBtn: {
    padding: "12px 20px",
    borderRadius: "12px",
    border: "1px solid rgba(153, 96, 168, 0.3)",
    background: "rgba(202, 175, 243, 0.15)",
    color: "#9960a8",
    fontWeight: "bold",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "6px",
    transition: "opacity 0.2s",
    flexShrink: 0,
  },
  cartContainer: {
    marginTop: "1.5rem",
    borderTop: "1px dashed rgba(28,7,0,0.1)",
    paddingTop: "1.5rem",
  },
  cartTitle: {
    fontSize: "0.85rem",
    fontWeight: "900",
    color: "#9960a8",
    textTransform: "uppercase",
    marginBottom: "1rem",
    marginTop: 0,
    opacity: 0.8,
  },
  cartList: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
  },
  cartItem: {
    display: "flex",
    flexDirection: "column",
    backgroundColor: "rgba(202, 175, 243, 0.08)",
    padding: "12px",
    borderRadius: "12px",
    border: "1px solid rgba(202, 175, 243, 0.2)",
    gap: "6px",
  },
  cartItemTop: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cartItemName: {
    fontSize: "0.9rem",
    fontWeight: "800",
    color: "#1c0700",
  },
  removeBtn: {
    background: "none",
    border: "none",
    color: "#1c0700",
    opacity: 0.4,
    cursor: "pointer",
    padding: 0,
  },
  cartItemDetails: {
    display: "flex",
    justifyContent: "space-between",
    fontSize: "0.8rem",
    opacity: 0.8,
    fontWeight: "600",
  },
  totalRow: {
    display: "flex",
    justifyContent: "space-between",
    marginTop: "1rem",
    fontSize: "1.1rem",
    fontWeight: "900",
    color: "#4e5f28",
  },
};
