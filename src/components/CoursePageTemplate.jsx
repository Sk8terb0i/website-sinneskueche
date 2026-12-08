import { useState, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import { db } from "../firebase";
import { doc, getDoc } from "firebase/firestore";
import Header from "./Header/Header";
import CourseTitle from "./CourseTitle/CourseTitle";
import PriceDisplay from "./PriceDisplay/PriceDisplay";
import RegisterShortcut from "./RegisterShortcut/RegisterShortcut";
import { useIsMobile } from "../hooks/useIsMobile";
import {
  Clock,
  Users,
  Globe,
  Mail,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Tag,
  Scissors,
  X,
  HeartHandshake,
  Coffee,
  Ticket,
  Music,
  Layers,
  Languages,
  User,
  Sparkles,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const getImage = (filename) => `/planets/${filename}`;

const ICON_MAP = {
  clock: Clock,
  users: Users,
  globe: Globe,
  mail: Mail,
  tag: Tag,
  scissors: Scissors,
  coffee: Coffee,
  ticket: Ticket,
  music: Music,
  layers: Layers,
  languages: Languages,
  user: User,
  sparkles: Sparkles,
};

const DEFAULT_TITLE_CONFIG = {
  desktop: {
    topIcon: { top: "-35px", left: "-80px" },
    bottomIcon: { top: "60px", left: "300px" },
    titleSize: "4.5rem",
  },
  mobile: {
    topIcon: { top: "-30px", left: "-50px" },
    bottomIcon: { top: "15px", left: "calc(100% - 35px)" },
    titleSize: "2.8rem",
  },
};

export default function CoursePageTemplate({
  config,
  currentLang = "en",
  setCurrentLang,
}) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isBookingExpanded, setIsBookingExpanded] = useState(false);
  const bookingRef = useRef(null);
  const [activeTab, setActiveTab] = useState(null);
  const isMobile = useIsMobile(769);
  const [coursePrice, setCoursePrice] = useState("");
  const [dynamicTitle, setDynamicTitle] = useState(null);

  const [galleryIndex, setGalleryIndex] = useState(0);
  const [lightboxImage, setLightboxImage] = useState(null);

  const lang = currentLang === "de" ? "de" : "en";
  const settingsId = config.settingsId || config.path.replace(/\//g, "");
  const priceSettingsId = config.priceSettingsId || settingsId;
  const galleryImages = config.galleryImages || [];

  // Fetch live price & optional custom course name from course_settings (PricingTab)
  useEffect(() => {
    let isMounted = true;
    const fetchSettings = async () => {
      try {
        const priceSnap = await getDoc(
          doc(db, "course_settings", priceSettingsId),
        );
        if (priceSnap.exists() && isMounted) {
          const data = priceSnap.data();
          const priceVal =
            data.packs?.priceSingle ||
            data.priceSingle ||
            data.singlePrice ||
            data.price;
          if (priceVal) setCoursePrice(`${priceVal} CHF`);
        } else if (config.fallbackPrice && isMounted) {
          setCoursePrice(config.fallbackPrice);
        }

        if (config.useDynamicTitle) {
          const titleSnap =
            settingsId === priceSettingsId
              ? priceSnap
              : await getDoc(doc(db, "course_settings", settingsId));
          if (titleSnap.exists() && isMounted) {
            const d = titleSnap.data();
            setDynamicTitle({ en: d.nameEn, de: d.nameDe });
          }
        }
      } catch (err) {
        console.error("Error fetching course settings:", err);
      }
    };
    fetchSettings();
    return () => {
      isMounted = false;
    };
  }, [
    settingsId,
    priceSettingsId,
    config.fallbackPrice,
    config.useDynamicTitle,
  ]);

  // Dynamic SEO Metadata & Canonical Tag
  useEffect(() => {
    const seo = config.seo?.[lang] || config.seo?.en;
    if (seo?.title) {
      document.title = seo.title;
    }
    if (seo?.description) {
      const metaDesc = document.querySelector('meta[name="description"]');
      if (metaDesc) metaDesc.setAttribute("content", seo.description);
    }

    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.setAttribute("rel", "canonical");
      document.head.appendChild(canonical);
    }
    canonical.setAttribute(
      "href",
      `https://sinneskueche.ch${config.path.replace(/\/$/, "")}/`,
    );
  }, [lang, config]);

  // Schema.org Structured Data (JSON-LD)
  useEffect(() => {
    const schemaName =
      config.schema?.name ||
      config.content?.en?.courses?.[0]?.title ||
      config.content?.en?.title;
    const schemaDesc =
      config.schema?.description || config.seo?.en?.description || "";
    if (!schemaName) return;

    const schemaData = {
      "@context": "https://schema.org",
      "@type": "Course",
      name: schemaName,
      description: schemaDesc,
      provider: {
        "@type": "Organization",
        name: "Sinnesküche",
        sameAs: "https://sinneskueche.ch",
      },
      hasCourseInstance: {
        "@type": "CourseInstance",
        courseMode: "OnSite",
        location: "Atelier Sinnesküche, Schlieren, Switzerland",
      },
    };

    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.innerHTML = JSON.stringify(schemaData);
    document.head.appendChild(script);

    return () => {
      if (document.head.contains(script)) {
        document.head.removeChild(script);
      }
    };
  }, [config]);

  const current = config.content?.[lang] || config.content?.en || {};
  const pageTitle =
    (config.useDynamicTitle && dynamicTitle?.[lang]) || current.title || "";
  const titleConfig = config.titleConfig || DEFAULT_TITLE_CONFIG;
  const titleIcons = (config.titleIcons || []).map((f) => getImage(f));
  const showGeneralInfo = config.showGeneralInfo !== false;

  const visibleGalleryCount = isMobile ? 1 : 3;
  const maxGalleryIndex = Math.max(
    0,
    galleryImages.length - visibleGalleryCount,
  );

  const nextGallerySlide = () =>
    setGalleryIndex((prev) => Math.min(prev + 1, maxGalleryIndex));
  const prevGallerySlide = () =>
    setGalleryIndex((prev) => Math.max(prev - 1, 0));

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.15, delayChildren: 0.1 },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    show: {
      opacity: 1,
      y: 0,
      transition: { type: "spring", stiffness: 50, damping: 15 },
    },
  };

  const styles = {
    main: {
      maxWidth: "1100px",
      margin: "0 auto",
      padding: "160px 20px 80px 20px",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      textAlign: "center",
      position: "relative",
      zIndex: 2,
    },
    welcomeText: {
      fontSize: "0.95rem",
      fontStyle: "italic",
      letterSpacing: "0.15em",
      color: "#1c0700",
      opacity: 0.7,
      marginBottom: "40px",
      fontWeight: "500",
    },
    galleryContainer: {
      width: "100%",
      maxWidth: "800px",
      marginBottom: "3rem",
      position: "relative",
    },
    galleryBtn: {
      background: "transparent",
      border: "none",
      width: "40px",
      height: "40px",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      color: "#9960a8",
      cursor: "pointer",
      transition: "transform 0.2s ease, opacity 0.2s ease",
      position: "absolute",
      top: "50%",
      transform: "translateY(-50%)",
      zIndex: 10,
    },
    courseCard: {
      backgroundColor: "rgba(202, 175, 243, 0.05)",
      border: "1px solid rgba(202, 175, 243, 0.2)",
      borderRadius: "24px",
      padding: isMobile ? "1.5rem" : "2.5rem",
      width: "100%",
      maxWidth: "800px",
      marginBottom: "2rem",
      textAlign: "left",
    },
    courseTitle: {
      fontFamily: "Harmond-SemiBoldCondensed",
      fontSize: isMobile ? "1.8rem" : "2.2rem",
      color: "#1c0700",
      marginTop: 0,
      marginBottom: "2rem",
      textAlign: "center",
    },
    infoGrid: {
      display: "flex",
      justifyContent: "center",
      gap: "12px",
      flexWrap: "wrap",
      maxWidth: "650px",
      margin: "0 auto 1.5rem auto",
    },
    infoItem: {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      padding: "8px 16px",
      background: "rgba(202, 175, 243, 0.15)",
      borderRadius: "100px",
      color: "#1c0700",
      fontSize: "0.85rem",
      fontWeight: "600",
    },
    description: {
      color: "#1c0700",
      opacity: 0.9,
      lineHeight: "1.6",
      whiteSpace: "pre-line",
      fontSize: "0.95rem",
    },
    accordionContainer: { marginTop: "24px", textAlign: "left", width: "100%" },
    accordionItem: {
      border: "1px solid rgba(202, 175, 243, 0.25)",
      borderRadius: "14px",
      marginBottom: "10px",
      overflow: "hidden",
      background: "rgba(202, 175, 243, 0.03)",
    },
    accordionHeader: {
      width: "100%",
      padding: "16px 20px",
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      background: "rgba(202, 175, 243, 0.06)",
      border: "none",
      cursor: "pointer",
      color: "#1c0700",
      fontSize: isMobile ? "0.85rem" : "0.95rem",
      fontWeight: "600",
      textAlign: "left",
    },
    accordionContent: {
      padding: "16px 20px",
      color: "#1c0700",
      opacity: 0.9,
      lineHeight: "1.6",
      whiteSpace: "pre-line",
      fontSize: isMobile ? "0.85rem" : "0.9rem",
    },
    generalInfoBox: {
      display: "flex",
      flexDirection: isMobile ? "column" : "row",
      gap: "20px",
      width: "100%",
      maxWidth: "800px",
      marginTop: "2rem",
      marginBottom: "3rem",
    },
    infoPanel: {
      flex: 1,
      backgroundColor: "#fdf8e1",
      border: "1px dashed rgba(28, 7, 0, 0.15)",
      borderRadius: "16px",
      padding: "1.5rem",
      textAlign: "left",
    },
  };

  return (
    <div
      className="course-container"
      style={{ position: "relative", overflow: "hidden", minHeight: "100vh" }}
    >
      <Header
        currentLang={currentLang}
        setCurrentLang={setCurrentLang}
        isMenuOpen={isMenuOpen}
        onMenuToggle={setIsMenuOpen}
      />

      {config.registerIcon && (
        <RegisterShortcut
          bookingRef={bookingRef}
          ctaText={
            current.ctaFloating ||
            (lang === "de" ? "jetzt buchen" : "register now")
          }
          planetImage={getImage(config.registerIcon)}
          onClick={() => setIsBookingExpanded(true)}
        />
      )}

      <style>{`
        @media (max-width: 768px) {
          .main-content { padding-top: 120px !important; padding-bottom: 40px !important; }
          .course-title-wrapper { order: -1; margin-bottom: 15px; }
          .welcome-text { margin-bottom: 25px !important; font-size: 0.85rem !important; width: 85vw !important; line-height: 1.5; }
        }
        .gallery-image-hover:hover {
          transform: scale(1.05);
        }
      `}</style>

      <motion.main
        style={styles.main}
        className="main-content"
        variants={containerVariants}
        initial="hidden"
        animate="show"
      >
        <motion.div variants={itemVariants} className="course-title-wrapper">
          <CourseTitle
            title={pageTitle}
            config={titleConfig}
            icons={titleIcons}
          />
        </motion.div>

        {current.welcome && (
          <motion.p
            variants={itemVariants}
            className="welcome-text"
            style={styles.welcomeText}
          >
            {current.welcome}
          </motion.p>
        )}

        {galleryImages.length > 0 && (
          <motion.div variants={itemVariants} style={styles.galleryContainer}>
            <button
              onClick={prevGallerySlide}
              disabled={galleryIndex === 0}
              style={{
                ...styles.galleryBtn,
                left: isMobile ? "-35px" : "-50px",
                opacity: galleryIndex === 0 ? 0 : 1,
                pointerEvents: galleryIndex === 0 ? "none" : "auto",
              }}
            >
              <ChevronLeft size={32} strokeWidth={1.5} />
            </button>

            <div
              style={{ overflow: "hidden", padding: "10px 0", width: "100%" }}
            >
              <motion.div
                drag="x"
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.2}
                onDragEnd={(e, { offset }) => {
                  if (offset.x < -50 && galleryIndex < maxGalleryIndex)
                    nextGallerySlide();
                  else if (offset.x > 50 && galleryIndex > 0)
                    prevGallerySlide();
                }}
                animate={{
                  x: `calc(-${(galleryIndex * 100) / visibleGalleryCount}% - ${(galleryIndex * 15) / visibleGalleryCount}px)`,
                }}
                transition={{ type: "spring", stiffness: 300, damping: 30 }}
                style={{ display: "flex", gap: "15px", width: "100%" }}
              >
                {galleryImages.map((src) => (
                  <div
                    key={src}
                    onClick={() => setLightboxImage(src)}
                    style={{
                      flex: `0 0 calc((100% - ${(visibleGalleryCount - 1) * 15}px) / ${visibleGalleryCount})`,
                      aspectRatio: "4/3",
                      borderRadius: "16px",
                      overflow: "hidden",
                      cursor: "zoom-in",
                      boxShadow: "0 4px 15px rgba(28, 7, 0, 0.05)",
                      border: "1px solid rgba(28, 7, 0, 0.05)",
                      boxSizing: "border-box",
                      position: "relative",
                    }}
                  >
                    <img
                      src={src}
                      alt="Gallery preview"
                      className="gallery-image-hover"
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        transition: "transform 0.3s ease",
                        pointerEvents: "none",
                      }}
                    />
                  </div>
                ))}
              </motion.div>
            </div>

            <button
              onClick={nextGallerySlide}
              disabled={galleryIndex >= maxGalleryIndex}
              style={{
                ...styles.galleryBtn,
                right: isMobile ? "-35px" : "-50px",
                opacity: galleryIndex >= maxGalleryIndex ? 0 : 1,
                pointerEvents:
                  galleryIndex >= maxGalleryIndex ? "none" : "auto",
              }}
            >
              <ChevronRight size={32} strokeWidth={1.5} />
            </button>
          </motion.div>
        )}

        {(current.courses || []).map((course, idx) => (
          <motion.div
            key={idx}
            variants={itemVariants}
            style={styles.courseCard}
          >
            {course.title && <h2 style={styles.courseTitle}>{course.title}</h2>}

            {course.details && course.details.length > 0 && (
              <div style={styles.infoGrid}>
                {course.details.map((item, dIdx) => {
                  const isPrice = item.type === "price";
                  const text = isPrice
                    ? coursePrice || item.fallbackText || ""
                    : item.text;
                  if (!text) return null;
                  const IconComp =
                    ICON_MAP[isPrice ? "tag" : item.icon] || Sparkles;
                  return (
                    <div key={dIdx} style={styles.infoItem}>
                      <div style={{ color: "#caaff3", display: "flex" }}>
                        <IconComp size={18} />
                      </div>
                      <span>{text}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {course.description && (
              <div style={styles.description}>
                {course.description
                  .split("**")
                  .map((chunk, i) =>
                    i % 2 === 1 ? <strong key={i}>{chunk}</strong> : chunk,
                  )}
              </div>
            )}

            {course.tabs && course.tabs.length > 0 && (
              <div style={styles.accordionContainer}>
                {course.tabs.map((tab, tIdx) => {
                  const tabId = `${idx}_${tIdx}`;
                  const isOpen = activeTab === tabId;
                  return (
                    <div key={tIdx} style={styles.accordionItem}>
                      <button
                        onClick={() => setActiveTab(isOpen ? null : tabId)}
                        style={styles.accordionHeader}
                      >
                        <span>{tab.title}</span>
                        <motion.div
                          animate={{ rotate: isOpen ? 180 : 0 }}
                          transition={{ duration: 0.2 }}
                          style={{ display: "flex", color: "#caaff3" }}
                        >
                          <ChevronUp size={20} />
                        </motion.div>
                      </button>
                      <motion.div
                        initial={false}
                        animate={{
                          height: isOpen ? "auto" : 0,
                          opacity: isOpen ? 1 : 0,
                        }}
                        transition={{ duration: 0.25, ease: "easeInOut" }}
                        style={{ overflow: "hidden" }}
                      >
                        <div style={styles.accordionContent}>{tab.content}</div>
                      </motion.div>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        ))}

        {showGeneralInfo && (
          <motion.div variants={itemVariants} style={styles.generalInfoBox}>
            <div style={styles.infoPanel}>
              <h3
                style={{
                  margin: "0 0 10px 0",
                  fontSize: "1.1rem",
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  color: "#4e5f28",
                }}
              >
                <HeartHandshake size={20} />{" "}
                {lang === "de" ? "Solidaritätsrabatt" : "Solidarity Discounts"}
              </h3>
              <p
                style={{
                  margin: 0,
                  fontSize: "0.85rem",
                  opacity: 0.85,
                  lineHeight: 1.5,
                }}
              >
                {lang === "de" ? (
                  <>
                    Ich biete einen Solidaritätsrabatt für Menschen mit
                    finanziellen Engpässen an. Frag einfach per{" "}
                    <Link
                      to="/contact"
                      style={{
                        color: "#4e5f28",
                        fontWeight: "bold",
                        textDecoration: "underline",
                      }}
                    >
                      Kontaktformular
                    </Link>{" "}
                    oder{" "}
                    <a
                      href="mailto:salut@sinneskueche.ch"
                      style={{
                        color: "#4e5f28",
                        fontWeight: "bold",
                        textDecoration: "underline",
                      }}
                    >
                      E-Mail (salut@sinneskueche.ch)
                    </a>{" "}
                    nach einem Code. Es sind keine Nachweise oder Erklärungen
                    erforderlich. Ich vertraue darauf, dass dieses Angebot fair
                    genutzt wird.
                  </>
                ) : (
                  <>
                    I offer a solidarity discount for anyone experiencing
                    financial constraints. Simply ask for a code via the{" "}
                    <Link
                      to="/contact"
                      style={{
                        color: "#4e5f28",
                        fontWeight: "bold",
                        textDecoration: "underline",
                      }}
                    >
                      contact form
                    </Link>{" "}
                    or{" "}
                    <a
                      href="mailto:salut@sinneskueche.ch"
                      style={{
                        color: "#4e5f28",
                        fontWeight: "bold",
                        textDecoration: "underline",
                      }}
                    >
                      email (salut@sinneskueche.ch)
                    </a>
                    . No proof or explanation is required. I trust that this
                    option is used fairly.
                  </>
                )}
              </p>
            </div>

            <div style={styles.infoPanel}>
              <h3
                style={{
                  margin: "0 0 10px 0",
                  fontSize: "1.1rem",
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  color: "#9960a8",
                }}
              >
                <Mail size={20} />{" "}
                {lang === "de"
                  ? "Workshops auf Anfrage"
                  : "On-Demand Workshops"}
              </h3>
              <p
                style={{
                  margin: 0,
                  fontSize: "0.85rem",
                  opacity: 0.85,
                  lineHeight: 1.5,
                }}
              >
                {lang === "de" ? (
                  <>
                    Suchst du nach einem individuellen Gruppen-Workshop, einem
                    kreativen Team-Event oder einer Session mit Freunden? Du
                    kannst Wunschtermine auf Anfrage per{" "}
                    <a
                      href="mailto:salut@sinneskueche.ch"
                      style={{
                        color: "#9960a8",
                        fontWeight: "bold",
                        textDecoration: "underline",
                      }}
                    >
                      E-Mail
                    </a>{" "}
                    buchen.
                  </>
                ) : (
                  <>
                    Looking for a custom group workshop, a creative team event,
                    or a session with friends? You can book custom dates on
                    demand by sending an{" "}
                    <a
                      href="mailto:salut@sinneskueche.ch"
                      style={{
                        color: "#9960a8",
                        fontWeight: "bold",
                        textDecoration: "underline",
                      }}
                    >
                      email
                    </a>
                    .
                  </>
                )}
              </p>
            </div>
          </motion.div>
        )}

        <motion.div
          variants={itemVariants}
          ref={bookingRef}
          style={{ width: "100%" }}
        >
          <PriceDisplay
            coursePath={config.path}
            currentLang={currentLang}
            forceExpand={isBookingExpanded}
          />
        </motion.div>
      </motion.main>

      <AnimatePresence>
        {lightboxImage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 99999,
              backgroundColor: "rgba(28, 7, 0, 0.85)",
              backdropFilter: "blur(5px)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "20px",
            }}
            onClick={() => setLightboxImage(null)}
          >
            <button
              style={{
                position: "absolute",
                top: "20px",
                right: "20px",
                background: "none",
                border: "none",
                color: "#fffce3",
                cursor: "pointer",
                padding: "8px",
                zIndex: 2,
              }}
            >
              <X size={32} />
            </button>
            <motion.img
              initial={{ scale: 0.8, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.8, opacity: 0, y: 20 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              src={lightboxImage}
              alt="Expanded view"
              style={{
                maxWidth: "100%",
                maxHeight: "90vh",
                objectFit: "contain",
                borderRadius: "12px",
                boxShadow: "0 20px 50px rgba(0,0,0,0.5)",
              }}
              onClick={(e) => e.stopPropagation()}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
