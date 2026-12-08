import { useState, useEffect, lazy, Suspense } from "react";
import { Routes, Route, useLocation } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import { Loader2 } from "lucide-react";

import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { db } from "./firebase";
import { doc, updateDoc } from "firebase/firestore";

import { syncPlanetCourseNames } from "./data/planets";

import Landing from "./pages/Landing";
import AtelierSelect from "./components/UI/AtelierSelect";
import CoursePageTemplate from "./components/CoursePageTemplate";
import { coursePages } from "./data/coursePages";

const Pottery = lazy(() => import("./pages/Pottery"));
const Singing = lazy(() => import("./pages/Singing"));
const Team = lazy(() => import("./pages/Team"));
const Location = lazy(() => import("./pages/Location"));
const Contact = lazy(() => import("./pages/Contact"));
const Rent = lazy(() => import("./pages/Rent"));
const TermsOfService = lazy(() => import("./pages/Legal/TermsOfService"));
const PrivacyPolicy = lazy(() => import("./pages/Legal/PrivacyPolicy"));
const Gallery = lazy(() => import("./pages/Gallery"));

const ArtisticVision = lazy(() => import("./pages/ArtisticVision"));
const ExtendedVoiceLab = lazy(() => import("./pages/ExtendedVoiceLab"));
const PerformingWords = lazy(() => import("./pages/PerformingWords"));
const SingingBasics = lazy(() => import("./pages/SingingBasicsWeekend"));
const GetInk = lazy(() => import("./pages/GetInk"));
const Digitalkueche = lazy(() => import("./pages/Digitalkueche"));
const Lederkueche = lazy(() => import("./pages/Lederkueche"));

// Lazy Auth & Profile imports
const Profile = lazy(() => import("./pages/Profile"));
const Success = lazy(() => import("./components/Confirm/Success"));
const RegisterGuest = lazy(() => import("./components/Profile/RegisterGuest"));
const StudentFiringForm = lazy(() => import("./pages/StudentFiringForm"));
const InstructorAvailability = lazy(
  () => import("./pages/InstructorAvailability"),
);

import PageTransition from "./components/PageTransition";
import Footer from "./components/Footer/Footer";
import { defaultLang, languages } from "./i18n";
import { planets } from "./data/planets";

// dynamic import for admin
const Admin = lazy(() => import("./pages/Admin/Admin"));

export default function App() {
  const { currentUser, userData, loading } = useAuth();
  const [showLangModal, setShowLangModal] = useState(false);
  const [forcedLang, setForcedLang] = useState("");

  const [currentLang, setCurrentLang] = useState(() => {
    const savedLang = localStorage.getItem("userLanguage");
    return savedLang && languages[savedLang] ? savedLang : defaultLang;
  });

  useEffect(() => {
    if (currentUser && userData && !userData.preferredLanguage) {
      setForcedLang(currentLang);
      setShowLangModal(true);
    } else {
      setShowLangModal(false);
    }
  }, [currentUser, userData]);

  const handleSaveForcedLang = async () => {
    try {
      await updateDoc(doc(db, "users", currentUser.uid), {
        preferredLanguage: forcedLang,
      });
      setCurrentLang(forcedLang);
      setShowLangModal(false);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    localStorage.setItem("userLanguage", currentLang);
    document.documentElement.lang = currentLang;
  }, [currentLang]);

  useEffect(() => {
    syncPlanetCourseNames();
  }, []);

  const location = useLocation();

  useEffect(() => {
    // 1. Get the current path (e.g., '/pottery')
    const path = location.pathname;

    // 2. Find if this path matches a course in your planets data
    const allCourses = planets
      .filter((p) => p.type === "courses")
      .flatMap((p) => p.courses || []);
    const activeCourse = allCourses.find((c) => c.link === path);

    // 3. Select the <meta name="description"> tag
    const metaDescription = document.querySelector('meta[name="description"]');

    if (activeCourse) {
      // If it's a course page, set specific title and description
      document.title = `${activeCourse.text[currentLang]} | Sinnesküche`;
      if (metaDescription) {
        // You can add a specific 'seoDesc' to your planets data later,
        // or just use a generic one for now:
        metaDescription.content =
          currentLang === "en"
            ? `Join our ${activeCourse.text.en} course at Sinnesküche Schlieren. Creative community space.`
            : `Besuche ${activeCourse.text.de} in der Sinnesküche Schlieren. Kreativer Gemeinschaftsort.`;
      }
    } else if (path === "/") {
      // Reset for the homepage
      document.title = "Sinnesküche";
      if (metaDescription) {
        metaDescription.content =
          currentLang === "en"
            ? "The Sinnesküche is a creative community space offering multisensory courses."
            : "Die Sinnesküche ist ein kreativer Gemeinschaftsort in Schlieren.";
      }
    }
  }, [location.pathname, currentLang]);

  if (loading) {
    return <PageLoader />;
  }

  return (
    <div style={layoutStyle}>
      <div style={contentWrapperStyle}>
        <AnimatePresence mode="wait">
          <Suspense fallback={<PageLoader />}>
            <Routes location={location} key={location.pathname}>
              {coursePages.map((cfg) => (
                <Route
                  key={cfg.path}
                  path={cfg.path}
                  element={
                    <PageTransition>
                      <CoursePageTemplate
                        config={cfg}
                        currentLang={currentLang}
                        setCurrentLang={setCurrentLang}
                      />
                    </PageTransition>
                  }
                />
              ))}
              <Route
                path="/"
                element={
                  <PageTransition>
                    <Landing
                      currentLang={currentLang}
                      setCurrentLang={setCurrentLang}
                    />
                  </PageTransition>
                }
              />

              <Route
                path="/profile"
                element={
                  <PageTransition>
                    <Profile
                      currentLang={currentLang}
                      setCurrentLang={setCurrentLang}
                    />
                  </PageTransition>
                }
              />

              <Route
                path="/pottery"
                element={
                  <PageTransition>
                    <Pottery
                      currentLang={currentLang}
                      setCurrentLang={setCurrentLang}
                    />
                  </PageTransition>
                }
              />

              <Route
                path="/singing"
                element={
                  <PageTransition>
                    <Singing
                      currentLang={currentLang}
                      setCurrentLang={setCurrentLang}
                    />
                  </PageTransition>
                }
              />

              <Route
                path="/artistic-vision"
                element={
                  <PageTransition>
                    <ArtisticVision
                      currentLang={currentLang}
                      setCurrentLang={setCurrentLang}
                    />
                  </PageTransition>
                }
              />

              <Route
                path="/extended-voice-lab"
                element={
                  <PageTransition>
                    <ExtendedVoiceLab
                      currentLang={currentLang}
                      setCurrentLang={setCurrentLang}
                    />
                  </PageTransition>
                }
              />

              <Route
                path="/performing-words"
                element={
                  <PageTransition>
                    <PerformingWords
                      currentLang={currentLang}
                      setCurrentLang={setCurrentLang}
                    />
                  </PageTransition>
                }
              />

              <Route
                path="/singing-basics"
                element={
                  <PageTransition>
                    <SingingBasics
                      currentLang={currentLang}
                      setCurrentLang={setCurrentLang}
                    />
                  </PageTransition>
                }
              />

              <Route
                path="/get-ink"
                element={
                  <PageTransition>
                    <GetInk
                      currentLang={currentLang}
                      setCurrentLang={setCurrentLang}
                    />
                  </PageTransition>
                }
              />

              <Route
                path="/digitalkueche"
                element={
                  <PageTransition>
                    <Digitalkueche
                      currentLang={currentLang}
                      setCurrentLang={setCurrentLang}
                    />
                  </PageTransition>
                }
              />

              <Route
                path="/lederkueche"
                element={
                  <PageTransition>
                    <Lederkueche
                      currentLang={currentLang}
                      setCurrentLang={setCurrentLang}
                    />
                  </PageTransition>
                }
              />

              <Route
                path="/team"
                element={
                  <PageTransition>
                    <Team
                      currentLang={currentLang}
                      setCurrentLang={setCurrentLang}
                    />
                  </PageTransition>
                }
              />

              <Route
                path="/location"
                element={
                  <PageTransition>
                    <Location
                      currentLang={currentLang}
                      setCurrentLang={setCurrentLang}
                    />
                  </PageTransition>
                }
              />

              <Route
                path="/contact"
                element={
                  <PageTransition>
                    <Contact
                      currentLang={currentLang}
                      setCurrentLang={setCurrentLang}
                    />
                  </PageTransition>
                }
              />

              <Route
                path="/rent"
                element={
                  <PageTransition>
                    <Rent
                      currentLang={currentLang}
                      setCurrentLang={setCurrentLang}
                    />
                  </PageTransition>
                }
              />

              <Route
                path="/success"
                element={
                  <PageTransition>
                    <Success
                      currentLang={currentLang}
                      setCurrentLang={setCurrentLang}
                    />
                  </PageTransition>
                }
              />
              <Route
                path="/gallery"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <PageTransition>
                      <Gallery
                        currentLang={currentLang}
                        setCurrentLang={setCurrentLang}
                      />
                    </PageTransition>
                  </Suspense>
                }
              />

              <Route
                path="/privacy"
                element={
                  <PageTransition>
                    <PrivacyPolicy
                      currentLang={currentLang}
                      setCurrentLang={setCurrentLang}
                    />
                  </PageTransition>
                }
              />
              <Route
                path="/terms"
                element={
                  <PageTransition>
                    <TermsOfService
                      currentLang={currentLang}
                      setCurrentLang={setCurrentLang}
                    />
                  </PageTransition>
                }
              />
              <Route
                path="/terms/:courseId"
                element={
                  <PageTransition>
                    <TermsOfService
                      currentLang={currentLang}
                      setCurrentLang={setCurrentLang}
                    />
                  </PageTransition>
                }
              />

              <Route
                path="/register-guest"
                element={
                  <PageTransition>
                    <RegisterGuest
                      currentLang={currentLang}
                      setCurrentLang={setCurrentLang}
                    />
                  </PageTransition>
                }
              />

              <Route
                path="/firing-registration"
                element={
                  <PageTransition>
                    <StudentFiringForm />
                  </PageTransition>
                }
              />

              <Route
                path="/availability"
                element={
                  <PageTransition>
                    <InstructorAvailability
                      currentLang={currentLang}
                      setCurrentLang={setCurrentLang}
                    />
                  </PageTransition>
                }
              />

              <Route
                path="/admin-sinneskueche"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <PageTransition>
                      <Admin
                        currentLang={currentLang}
                        setCurrentLang={setCurrentLang}
                      />
                    </PageTransition>
                  </Suspense>
                }
              />
            </Routes>
          </Suspense>
        </AnimatePresence>
      </div>
      <Footer currentLang={currentLang} key={location.pathname} />

      {/* Forced Language Selection Modal for Existing Users */}
      {showLangModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            backgroundColor: "rgba(28, 7, 0, 0.6)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
          }}
        >
          <div
            style={{
              backgroundColor: "#fffce3",
              padding: "2rem",
              borderRadius: "24px",
              width: "100%",
              maxWidth: "400px",
              display: "flex",
              flexDirection: "column",
              gap: "1rem",
            }}
          >
            <h2
              style={{
                fontFamily: "Harmond-SemiBoldCondensed",
                fontSize: "2rem",
                margin: 0,
                color: "#1c0700",
              }}
            >
              {currentLang === "de"
                ? "Wähle deine Sprache"
                : "Select your language"}
            </h2>
            <p style={{ margin: 0, fontSize: "0.9rem", opacity: 0.7 }}>
              {currentLang === "de"
                ? "Bitte wähle deine bevorzugte Sprache für E-Mails und dein Profil aus."
                : "Please select your preferred language for emails and your profile."}
            </p>
            <AtelierSelect
              value={forcedLang}
              onChange={(val) => setForcedLang(val)}
              options={[
                { value: "en", label: "English" },
                { value: "de", label: "Deutsch" },
              ]}
            />
            <button
              onClick={handleSaveForcedLang}
              style={{
                padding: "14px",
                backgroundColor: "#caaff3",
                color: "#1c0700",
                border: "none",
                borderRadius: "100px",
                fontWeight: "bold",
                fontSize: "1rem",
                cursor: "pointer",
                marginTop: "0.5rem",
              }}
            >
              {currentLang === "de" ? "Speichern" : "Save"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const layoutStyle = {
  display: "flex",
  flexDirection: "column",
  minHeight: "100vh",
  backgroundColor: "#fffce3",
};

const contentWrapperStyle = {
  flex: 1,
};

const loadingContainerStyle = {
  width: "100vw",
  height: "100vh",
  backgroundColor: "#fffce3",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};

function PageLoader() {
  return (
    <div style={loadingContainerStyle}>
      <Loader2 className="spinner" size={38} color="#caaff3" />
    </div>
  );
}
