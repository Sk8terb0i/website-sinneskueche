import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { auth, db } from "../firebase";
import { signOut } from "firebase/auth";
import { useAuth } from "../contexts/AuthContext";
import {
  collection,
  getDocs,
  query,
  where,
  orderBy,
  doc,
  getDoc,
  limit,
} from "firebase/firestore";

import Header from "../components/Header/Header";
import PersonalInfoCard from "../components/Profile/PersonalInfoCard";
import BookingsCard from "../components/Profile/BookingsCard";
import BuyPackCard from "../components/Profile/BuyPackCard";
import PackStatusCard from "../components/Profile/PackStatusCard";
import RentalBookingsCard from "../components/Profile/RentalBookingsCard";
import PotteryFiringCard from "../components/Profile/PotteryFiringCard";
import PrinterBookingsCard from "../components/Profile/PrinterBookingsCard";
import TeachingCard from "../components/Profile/TeachingCard";
import FamilyMemberCard from "../components/Profile/FamilyMemberCard";

import { LogOut, Loader2, User, Ticket, LayoutDashboard } from "lucide-react";

export default function Profile({ currentLang, setCurrentLang }) {
  const { currentUser, userData, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [packCourses, setPackCourses] = useState([]);
  const [teachingEvents, setTeachingEvents] = useState([]);
  const [isScheduleLoading, setIsScheduleLoading] = useState(false);

  const [hasPotteryHistory, setHasPotteryHistory] = useState(false);
  const [hasRentalAccess, setHasRentalAccess] = useState(false);
  const [isPrinterEnabled, setIsPrinterEnabled] = useState(false);

  const [isMobile, setIsMobile] = useState(window.innerWidth < 1024);
  const [activeTab, setActiveTab] = useState("dashboard");

  useEffect(() => {
    const checkPottery = async () => {
      if (!currentUser || !userData) return;
      const hasCode = !!userData.firingCode;
      const hasCredits =
        userData.credits &&
        Object.keys(userData.credits).some((k) =>
          k.toLowerCase().includes("pottery"),
        );
      if (hasCode || hasCredits) {
        setHasPotteryHistory(true);
        return;
      }
      try {
        const snap = await getDocs(
          query(
            collection(db, "bookings"),
            where("userId", "==", currentUser.uid),
          ),
        );
        setHasPotteryHistory(
          snap.docs.some((doc) =>
            doc.data().coursePath?.toLowerCase().includes("pottery"),
          ),
        );
      } catch (e) {
        console.error(e);
      }
    };
    checkPottery();
  }, [currentUser, userData]);

  useEffect(() => {
    if (userData) {
      setIsPrinterEnabled(!!userData.showPrinterInProfile);
    }
  }, [userData]);

  useEffect(() => {
    const checkRentalAccess = async () => {
      if (!currentUser) return;
      try {
        const configDoc = await getDoc(doc(db, "settings", "admin_config"));
        if (configDoc.exists() && configDoc.data().showRentalInProfile) {
          setHasRentalAccess(true);
        }
        const snap = await getDocs(
          query(
            collection(db, "rental_bookings"),
            where("userId", "==", currentUser.uid),
            limit(1),
          ),
        );
        if (!snap.empty) setHasRentalAccess(true);
      } catch (e) {
        console.error("Rental access check failed:", e);
      }
    };
    checkRentalAccess();
  }, [currentUser]);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 1024);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    if (!authLoading && !currentUser) navigate("/");
  }, [currentUser, authLoading, navigate]);

  useEffect(() => {
    const fetchProfileData = async () => {
      if (!currentUser) return;
      setIsScheduleLoading(true);
      try {
        const packSnap = await getDocs(collection(db, "course_settings"));
        setPackCourses(
          packSnap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter(
              (c) =>
                c.isVisible !== false &&
                ((c.hasPack && c.packs?.length > 0) ||
                  parseFloat(c.priceSingle || 0) > 0),
            ),
        );

        const today = new Date().toISOString().split("T")[0];
        const qEvents = query(
          collection(db, "events"),
          where("instructorId", "==", currentUser.uid),
          orderBy("date", "asc"),
        );
        const qWork = query(
          collection(db, "work_schedule"),
          where("userId", "==", currentUser.uid),
          orderBy("date", "asc"),
        );

        const [eventsSnap, workSnap] = await Promise.all([
          getDocs(qEvents),
          getDocs(qWork),
        ]);

        const rawEvents = [
          ...eventsSnap.docs.map((d) => ({
            id: d.id,
            ...d.data(),
            fromEventsTable: true,
          })),
          ...workSnap.docs.map((d) => ({
            id: d.id,
            ...d.data(),
            fromEventsTable: false,
          })),
        ];

        const enriched = await Promise.all(
          rawEvents.map(async (ev) => {
            let fullCoInstructors = [];

            if (ev.instructors) {
              // SCENARIO 1: IDs are already on the event object
              const others = ev.instructors.filter(
                (id) => id !== currentUser.uid,
              );
              fullCoInstructors = await Promise.all(
                others.map(async (id) => {
                  // FIXED: changed otherIds to others
                  const uDoc = await getDoc(doc(db, "users", id));
                  if (uDoc.exists()) {
                    const d = uDoc.data();
                    return {
                      name:
                        `${d.firstName || ""} ${d.lastName || ""}`.trim() || id,
                      pronouns: d.pronouns || "",
                    };
                  }
                  return null;
                }),
              );
            } else {
              // SCENARIO 2: Find coworkers based on same date and course path
              const othersSnap = await getDocs(
                query(
                  collection(db, "work_schedule"),
                  where("date", "==", ev.date),
                  where("coursePath", "==", ev.coursePath || ""),
                ),
              );
              const otherIds = othersSnap.docs
                .map((d) => d.data().userId)
                .filter((id) => id !== currentUser.uid);

              fullCoInstructors = await Promise.all(
                otherIds.map(async (id) => {
                  const uDoc = await getDoc(doc(db, "users", id));
                  if (uDoc.exists()) {
                    const d = uDoc.data();
                    return {
                      name:
                        `${d.firstName || ""} ${d.lastName || ""}`.trim() || id,
                      pronouns: d.pronouns || "",
                    };
                  }
                  return null;
                }),
              );
            }
            // Pass the clean array of objects to the TeachingCard
            return {
              ...ev,
              fullCoInstructors: fullCoInstructors.filter(Boolean),
            };
          }),
        );
        setTeachingEvents(
          enriched
            .filter((e) => e.date >= today)
            .sort((a, b) => a.date.localeCompare(b.date)),
        );
      } catch (err) {
        console.error(err);
      } finally {
        setIsScheduleLoading(false);
      }
    };
    fetchProfileData();
  }, [currentUser]);

  if (authLoading || (!currentUser && !userData)) {
    return (
      <div style={styles.loadingWrapper}>
        <Loader2 className="spinner" size={40} color="#caaff3" />
      </div>
    );
  }

  const t = {
    en: {
      title: "My Profile",
      logout: "log out",
      tabDashboard: "Home",
      tabShop: "Shop",
      tabMe: "Me",
      teachingTitle: "Teaching Schedule",
      workingWith: "Working with:",
      workingAlone: "Working alone",
      myCourses: "My booked dates",
      noCourses: "No bookings yet.",
      buyPack: "Buy session pack",
      selectCourse: "Select a course",
      buyNow: "Buy pack",
      noCredits: "No active session packs yet.",
      rentalTitle: "Rental Management",
      credits: "Credits",
      remaining: "remaining",
    },
    de: {
      title: "Mein Profil",
      logout: "abmelden",
      tabDashboard: "Home",
      tabShop: "Shop",
      tabMe: "Ich",
      teachingTitle: "Stundenplan",
      workingWith: "Zusammen mit:",
      workingAlone: "Alleine",
      myCourses: "Geplante Termine",
      noCourses: "Keine Buchungen.",
      buyPack: "Session-karte kaufen",
      selectCourse: "Kurs auswählen",
      buyNow: "Karte kaufen",
      noCredits: "Noch kein Guthaben vorhanden.",
      rentalTitle: "Gemieteter Raum",
      credits: "Guthaben",
      remaining: "verbleibend",
    },
  }[currentLang];
  return (
    <div style={styles.pageWrapper}>
      <Header
        currentLang={currentLang}
        setCurrentLang={setCurrentLang}
        isMenuOpen={isMenuOpen}
        onMenuToggle={setIsMenuOpen}
      />
      <main style={styles.main}>
        <div style={styles.headerRow}>
          <h1 style={styles.title(isMobile)}>{t.title}</h1>
          <button onClick={() => signOut(auth)} style={styles.logoutBtn}>
            <LogOut size={16} /> {t.logout}
          </button>
        </div>

        {isMobile ? (
          <>
            <div style={styles.tabNav}>
              <button
                onClick={() => setActiveTab("dashboard")}
                style={styles.tabBtn(activeTab === "dashboard")}
              >
                <LayoutDashboard size={16} /> {t.tabDashboard}
              </button>
              <button
                onClick={() => setActiveTab("shop")}
                style={styles.tabBtn(activeTab === "shop")}
              >
                <Ticket size={16} /> {t.tabShop}
              </button>
              <button
                onClick={() => setActiveTab("me")}
                style={styles.tabBtn(activeTab === "me")}
              >
                <User size={16} /> {t.tabMe}
              </button>
            </div>
            <div style={styles.mobileContentStack}>
              {activeTab === "dashboard" && (
                <>
                  {hasPotteryHistory && (
                    <PotteryFiringCard
                      currentUser={currentUser}
                      currentLang={currentLang}
                    />
                  )}
                  {isPrinterEnabled && (
                    <PrinterBookingsCard
                      userId={currentUser.uid}
                      currentLang={currentLang}
                      userData={userData}
                    />
                  )}
                  <TeachingCard
                    teachingEvents={teachingEvents}
                    isScheduleLoading={isScheduleLoading}
                    currentLang={currentLang}
                    t={t}
                    isMobile={isMobile}
                  />
                  <BookingsCard
                    userId={currentUser.uid}
                    currentLang={currentLang}
                    t={t}
                    userData={userData}
                  />
                  {hasRentalAccess && (
                    <RentalBookingsCard t={t} currentLang={currentLang} />
                  )}
                </>
              )}
              {activeTab === "shop" && (
                <>
                  <PackStatusCard
                    currentUser={currentUser}
                    userData={userData}
                    currentLang={currentLang}
                    packCourses={packCourses}
                    t={t}
                  />
                  <BuyPackCard
                    packCourses={packCourses}
                    currentLang={currentLang}
                    t={t}
                    userData={userData}
                  />
                </>
              )}
              {activeTab === "me" && (
                <>
                  <PersonalInfoCard
                    currentUser={currentUser}
                    userData={userData}
                    currentLang={currentLang}
                    t={t}
                  />
                  {/* Add Family Member Card Here */}
                  <FamilyMemberCard
                    currentUser={currentUser}
                    userData={userData}
                    currentLang={currentLang}
                  />
                </>
              )}
            </div>
          </>
        ) : (
          <div style={styles.grid}>
            <div style={styles.leftColumn}>
              <PersonalInfoCard
                currentUser={currentUser}
                userData={userData}
                currentLang={currentLang}
                t={t}
              />
              {/* Add Family Member Card Here */}
              <FamilyMemberCard
                currentUser={currentUser}
                userData={userData}
                currentLang={currentLang}
              />
              <PackStatusCard
                currentUser={currentUser}
                userData={userData}
                currentLang={currentLang}
                packCourses={packCourses}
                t={t}
              />
              <BuyPackCard
                packCourses={packCourses}
                currentLang={currentLang}
                t={t}
                userData={userData}
              />
            </div>
            <div style={styles.sideColumn}>
              <TeachingCard
                teachingEvents={teachingEvents}
                isScheduleLoading={isScheduleLoading}
                currentLang={currentLang}
                t={t}
                isMobile={isMobile}
              />
              {hasPotteryHistory && (
                <PotteryFiringCard
                  currentUser={currentUser}
                  currentLang={currentLang}
                />
              )}
              {isPrinterEnabled && (
                <PrinterBookingsCard
                  userId={currentUser.uid}
                  currentLang={currentLang}
                  userData={userData}
                />
              )}
              {hasRentalAccess && (
                <RentalBookingsCard t={t} currentLang={currentLang} />
              )}
              <BookingsCard
                userId={currentUser.uid}
                currentLang={currentLang}
                t={t}
                userData={userData}
              />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

const styles = {
  loadingWrapper: {
    height: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fffce3",
  },
  pageWrapper: {
    minHeight: "100vh",
    backgroundColor: "#fffce3",
    paddingBottom: "5rem",
  },
  main: {
    maxWidth: "1200px",
    margin: "0 auto",
    padding: "140px 20px 20px 20px",
  },
  headerRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "2.5rem",
  },
  title: (isMobile) => ({
    fontFamily: "Harmond-SemiBoldCondensed",
    fontSize: "3.5rem",
    color: "#1c0700",
    margin: 0,
    fontWeight: isMobile ? "normal" : undefined,
  }),
  logoutBtn: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    background: "#fdf8e1",
    border: "1px solid rgba(28, 7, 0, 0.1)",
    padding: "10px 20px",
    borderRadius: "100px",
    cursor: "pointer",
    fontWeight: "bold",
  },
  grid: { display: "flex", gap: "2rem", alignItems: "flex-start" },
  leftColumn: {
    flex: "1 1 400px",
    display: "flex",
    flexDirection: "column",
    gap: "2rem",
  },
  sideColumn: {
    flex: "1 1 600px",
    display: "flex",
    flexDirection: "column",
    gap: "2rem",
  },
  tabNav: {
    display: "flex",
    background: "rgba(202, 175, 243, 0.1)",
    padding: "6px",
    borderRadius: "100px",
    marginBottom: "2rem",
    gap: "6px",
    border: "1px solid rgba(202, 175, 243, 0.3)",
  },
  tabBtn: (isActive) => ({
    flex: 1,
    display: "flex",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: "6px",
    padding: "10px 5px",
    border: "none",
    background: isActive ? "#caaff3" : "transparent",
    color: "#1c0700",
    fontWeight: "800",
    borderRadius: "100px",
    cursor: "pointer",
    fontSize: "0.75rem",
  }),
  mobileContentStack: {
    display: "flex",
    flexDirection: "column",
    gap: "1.5rem",
  },
};
