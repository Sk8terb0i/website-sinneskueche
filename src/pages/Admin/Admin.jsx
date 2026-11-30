import React, { useState, useEffect, useMemo } from "react";
import { auth, db } from "../../firebase";
import {
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  sendPasswordResetEmail,
} from "firebase/auth";
import {
  doc,
  getDoc,
  getDocs,
  updateDoc,
  collection,
  onSnapshot,
} from "firebase/firestore";
import {
  LogOut,
  Lock,
  Loader2,
  Calendar as CalendarIcon,
  Tag,
  LayoutGrid,
  Ticket,
  CreditCard,
  Users,
  FileText,
  Bell,
  CalendarClock,
  Pin,
  Mail,
  Flame,
  Package,
  Printer,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  Settings,
  Check,
  GripVertical,
  ArrowUp,
  ArrowDown,
  PlusCircle,
  Trash2,
  Paintbrush,
  CalendarDays,
  DollarSign,
} from "lucide-react";

import Header from "../../components/Header/Header";
import EventsTab from "./EventsTab";
import PricingTab from "./PricingTab";
import RentalTab from "./RentalTab";
import PaymentOverviewTab from "./PaymentOverviewTab";
import PromotionsTab from "./PromotionsTab";
import PackCodesTab from "./PackCodesTab";
import ProfilesTab from "./ProfilesTab";
import TermsTab from "./TermsTab";
import RemindersTab from "./RemindersTab";
import ScheduleTab from "./ScheduleTab";
import EmailTemplatesTab from "./EmailTemplatesTab";
import FiringTab from "./FiringTab";
import InventoryTab from "./InventoryTab";
import PrinterTab from "./PrinterTab";
import MessagesTab from "./MessagesTab";
import CalendarsTab from "./CalendarsTab";

import {
  loginWrapperStyle,
  loginCardStyle,
  headerStyle,
  logoutBtnStyle,
  tabContainerStyle,
  tabButtonStyle,
  labelStyle,
  inputStyle,
  btnStyle,
  forgotLinkStyle,
} from "./AdminStyles";

export default function Admin({ currentLang, setCurrentLang }) {
  const [user, setUser] = useState(null);
  const [adminData, setAdminData] = useState(null);
  const [checkingRole, setCheckingRole] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isCustomizingNav, setIsCustomizingNav] = useState(false);

  const [navConfig, setNavConfig] = useState(null);
  const [draggedTab, setDraggedTab] = useState(null);
  const [dragOverTarget, setDragOverTarget] = useState(null);
  const [pendingRentalCount, setPendingRentalCount] = useState(0);
  const [pendingMessageCount, setPendingMessageCount] = useState(0);
  const [shoppingListCount, setShoppingListCount] = useState(0);

  const [windowWidth, setWindowWidth] = useState(window.innerWidth);
  const isMobile = windowWidth < 900;
  const isCompactNav = windowWidth < 1200;
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const ALL_LABELS = {
    en: {
      loginTitle: "Atelier Login",
      email: "Email",
      password: "Password",
      forgot: "Forgot?",
      signIn: "Sign In",
      fullAdmin: "Admin",
      courseAdmin: "Course Admin",
      logout: "Logout",
      events: "Events",
      profiles: "Profiles",
      courseMgmt: "Course Management",
      schedule: "Work Schedule",
      reminders: "Reminders",
      terms: "Terms",
      emails: "Email Templates",
      packCodes: "Pack Codes",
      promotions: "Promotions",
      rental: "Rental",
      defaultView: "Default View",
      setDefault: "Set as Default",
      firing: "Firing Schedule",
      inventory: "Studio Inventory",
      printer: "3D Printer",
      messages: "Messages",
      paymentOverview: "Payment Overview",
      customize: "Customize Nav",
      save: "Save Layout",
      addGroup: "Add Group",
      deleteGroup: "Delete Group",
      groupName: "Group Name",
      setGroupColor: "Set Group Color",
      calendars: "Calendar Config",
    },
    de: {
      loginTitle: "Atelier Login",
      email: "E-Mail",
      password: "Passwort",
      forgot: "Vergessen?",
      signIn: "Anmelden",
      fullAdmin: "Admin",
      courseAdmin: "Kurs-Admin",
      logout: "Abmelden",
      events: "Termine",
      profiles: "Profile",
      courseMgmt: "Kurse Verwalten",
      schedule: "Stundenplan",
      reminders: "Erinnerungen",
      terms: "AGB",
      emails: "E-Mail Vorlagen",
      packCodes: "Punkte-Pakete",
      promotions: "Rabattcodes",
      rental: "Vermietung",
      defaultView: "Standardansicht",
      setDefault: "Als Standard setzen",
      firing: "Brennplan",
      inventory: "Atelier Inventar",
      printer: "3D-Drucker",
      messages: "Nachrichten",
      paymentOverview: "Zahlungsübersicht",
      customize: "Nav anpassen",
      save: "Layout speichern",
      addGroup: "Gruppe hinzufügen",
      deleteGroup: "Gruppe löschen",
      groupName: "Gruppenname",
      setGroupColor: "Gruppenfarbe setzen",
      calendars: "Kalender-Konfig",
    },
  };

  const labels = ALL_LABELS[currentLang || "en"];

  const DEFAULT_NAV = {
    groups: [
      {
        id: "g1",
        name: { en: "Management", de: "Verwaltung" },
        items: ["events", "profiles", "payment-overview", "inventory"],
      },
      {
        id: "g2",
        name: { en: "Tools", de: "Werkzeuge" },
        items: [
          "course-management",
          "calendars",
          "schedule",
          "reminders",
          "terms",
          "emails",
        ],
      },
      {
        id: "g3",
        name: { en: "Marketing", de: "Marketing" },
        items: ["pack-codes", "promotions"],
      },
      {
        id: "g4",
        name: { en: "Studio", de: "Studio" },
        items: ["firing", "printer", "messages", "rental"],
      },
    ],
    tabSettings: {},
  };

  const defaultTabKeys = {
    events: "events",
    profiles: "profiles",
    "payment-overview": "paymentOverview",
    "course-management": "courseMgmt",
    calendars: "calendars",
    schedule: "schedule",
    reminders: "reminders",
    terms: "terms",
    emails: "emails",
    "pack-codes": "packCodes",
    promotions: "promotions",
    rental: "rental",
    firing: "firing",
    inventory: "inventory",
    printer: "printer",
    messages: "messages",
  };

  const getTabLabel = (tabKey, lang) => {
    const customName = navConfig?.tabSettings?.[tabKey]?.name?.[lang];
    if (customName && customName.trim() !== "") return customName;
    return ALL_LABELS[lang]?.[defaultTabKeys[tabKey]] || tabKey;
  };

  const TAB_META = {
    events: {
      icon: <CalendarIcon size={18} />,
      label: labels.events,
      adminOnly: false,
    },
    profiles: {
      icon: <Users size={18} />,
      label: labels.profiles,
      adminOnly: true,
    },
    "course-management": {
      icon: <Tag size={18} />,
      label: labels.courseMgmt,
      adminOnly: false,
    },
    calendars: {
      icon: <CalendarDays size={18} />,
      label: labels.calendars,
      adminOnly: false,
    },
    schedule: {
      icon: <CalendarClock size={18} />,
      label: labels.schedule,
      adminOnly: false,
    },
    reminders: {
      icon: <Bell size={18} />,
      label: labels.reminders,
      adminOnly: false,
    },
    terms: {
      icon: <FileText size={18} />,
      label: labels.terms,
      adminOnly: false,
    },
    emails: {
      icon: <Mail size={18} />,
      label: labels.emails,
      adminOnly: false,
    },
    "pack-codes": {
      icon: <CreditCard size={18} />,
      label: labels.packCodes,
      adminOnly: true,
    },
    promotions: {
      icon: <Ticket size={18} />,
      label: labels.promotions,
      adminOnly: false,
    },
    rental: {
      icon: <LayoutGrid size={18} />,
      label: labels.rental,
      adminOnly: true,
    },
    firing: {
      icon: <Flame size={18} />,
      label: labels.firing,
      adminOnly: true,
    },
    inventory: {
      icon: <Package size={18} />,
      label: labels.inventory,
      adminOnly: true,
    },
    printer: {
      icon: <Printer size={18} />,
      label: labels.printer,
      adminOnly: true,
    },
    messages: {
      icon: <MessageSquare size={18} />,
      label: labels.messages,
      adminOnly: true,
    },
    "payment-overview": {
      icon: <DollarSign size={18} />,
      label: labels.paymentOverview,
      adminOnly: true,
    },
  };

  const [activeTab, setActiveTab] = useState(() => {
    const searchParams = new URLSearchParams(window.location.search);
    return (
      searchParams.get("tab") ||
      localStorage.getItem("adminActiveTab") ||
      "events"
    );
  });

  const [defaultTab, setDefaultTab] = useState(
    () => localStorage.getItem("adminDefaultTab") || "events",
  );
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem("adminActiveTab", activeTab);
  }, [activeTab]);

  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener("resize", handleResize);
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        try {
          const userDoc = await getDoc(doc(db, "users", currentUser.uid));
          const data = userDoc.data();
          if (
            userDoc.exists() &&
            (data.role === "admin" || data.role === "course_admin")
          ) {
            setUser(currentUser);
            setAdminData(data);

            // Merge newly added tabs into existing saved layouts
            let loadedConfig = data.navConfig;
            if (loadedConfig) {
              const loadedItems = loadedConfig.groups.flatMap((g) => g.items);
              DEFAULT_NAV.groups.forEach((defGroup) => {
                defGroup.items.forEach((defItem) => {
                  if (!loadedItems.includes(defItem)) {
                    // Inject missing tab into its default group (or the first group as fallback)
                    const targetGroup =
                      loadedConfig.groups.find((g) => g.id === defGroup.id) ||
                      loadedConfig.groups[0];
                    if (targetGroup) targetGroup.items.push(defItem);
                  }
                });
              });
            } else {
              loadedConfig = DEFAULT_NAV;
            }

            setNavConfig(loadedConfig);
          } else {
            setUser(null);
            setAdminData(null);
          }
        } catch (error) {
          setUser(null);
        }
      } else {
        setUser(null);
        setAdminData(null);
      }
      setCheckingRole(false);
    });
    return () => {
      unsubscribe();
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  const handleSaveNav = async () => {
    if (!user) return;
    setIsLoading(true);
    try {
      await updateDoc(doc(db, "users", user.uid), { navConfig });
      setIsCustomizingNav(false);
    } catch (e) {
      alert("Error saving layout: " + e.message);
    } finally {
      setIsLoading(false);
    }
  };

  const addGroup = () => {
    setNavConfig((prev) => ({
      ...prev,
      groups: [
        ...prev.groups,
        {
          id: Date.now().toString(),
          name: { en: "New Group", de: "Neue Gruppe" },
          items: [],
        },
      ],
    }));
  };

  const deleteGroup = (groupIdx) => {
    if (navConfig.groups.length <= 1)
      return alert("You must have at least one group.");
    const newConfig = { ...navConfig };
    const itemsToMove = newConfig.groups[groupIdx].items;
    newConfig.groups.splice(groupIdx, 1);
    newConfig.groups[0].items = [...newConfig.groups[0].items, ...itemsToMove];
    setNavConfig(newConfig);
  };

  const moveItem = (groupIdx, itemIdx, direction) => {
    setNavConfig((prev) => {
      const groups = prev.groups.map((g) => ({ ...g, items: [...g.items] }));
      const items = groups[groupIdx].items;
      const targetIdx = direction === "up" ? itemIdx - 1 : itemIdx + 1;

      if (targetIdx >= 0 && targetIdx < items.length) {
        [items[itemIdx], items[targetIdx]] = [items[targetIdx], items[itemIdx]];
      } else if (direction === "up" && groupIdx > 0) {
        // Move to end of previous group if at top
        const [moved] = items.splice(itemIdx, 1);
        groups[groupIdx - 1].items.push(moved);
      } else if (direction === "down" && groupIdx < groups.length - 1) {
        // Move to start of next group if at bottom
        const [moved] = items.splice(itemIdx, 1);
        groups[groupIdx + 1].items.unshift(moved);
      }
      return { ...prev, groups };
    });
  };

  const handleDropTab = (targetGroupIdx, targetItemIdx = null) => {
    if (!draggedTab) return;
    const { groupIdx: srcGroupIdx, itemIdx: srcItemIdx } = draggedTab;

    setNavConfig((prev) => {
      const groups = prev.groups.map((g) => ({ ...g, items: [...g.items] }));
      const [movedItem] = groups[srcGroupIdx].items.splice(srcItemIdx, 1);

      if (targetItemIdx === null) {
        groups[targetGroupIdx].items.push(movedItem);
      } else {
        let insertIdx = targetItemIdx;
        // Adjust index when dragging downward within the same group
        if (srcGroupIdx === targetGroupIdx && srcItemIdx < targetItemIdx) {
          insertIdx -= 1;
        }
        groups[targetGroupIdx].items.splice(insertIdx, 0, movedItem);
      }

      return { ...prev, groups };
    });

    setDraggedTab(null);
    setDragOverTarget(null);
  };

  const updateGroupName = (groupIdx, lang, val) => {
    const newConfig = { ...navConfig };
    newConfig.groups[groupIdx].name[lang] = val;
    setNavConfig(newConfig);
  };

  const updateTabName = (tabKey, lang, val) => {
    setNavConfig((prev) => ({
      ...prev,
      tabSettings: {
        ...prev.tabSettings,
        [tabKey]: {
          ...prev.tabSettings?.[tabKey],
          name: { ...prev.tabSettings?.[tabKey]?.name, [lang]: val },
        },
      },
    }));
  };

  const updateTabColor = (tabKey, color) => {
    setNavConfig((prev) => ({
      ...prev,
      tabSettings: {
        ...prev.tabSettings,
        [tabKey]: { ...prev.tabSettings[tabKey], color },
      },
    }));
  };

  const updateGroupColor = (groupIdx, color) => {
    const newConfig = { ...navConfig };
    newConfig.groups[groupIdx].items.forEach((tabKey) => {
      newConfig.tabSettings[tabKey] = {
        ...newConfig.tabSettings[tabKey],
        color,
      };
    });
    setNavConfig(newConfig);
  };

  const getGroupUniformColor = (items) => {
    if (items.length === 0) return null;
    const colors = items.map(
      (id) => navConfig?.tabSettings?.[id]?.color || "#caaff3",
    );
    const firstColor = colors[0];
    return colors.every((c) => c === firstColor) ? firstColor : null;
  };

  useEffect(() => {
    if (!user || adminData?.role !== "admin") return;
    const unsubscribe = onSnapshot(collection(db, "rent_requests"), (snap) => {
      const pending = snap.docs.filter(
        (doc) =>
          doc.data().status === "pending" ||
          doc.data().status === "new" ||
          !doc.data().status,
      );
      setPendingRentalCount(pending.length);
    });
    return () => unsubscribe();
  }, [user, adminData]);

  useEffect(() => {
    if (!user || adminData?.role !== "admin") return;
    const unsubscribe = onSnapshot(
      collection(db, "contact_messages"),
      (snap) => {
        const unread = snap.docs.filter((doc) => doc.data().status === "new");
        setPendingMessageCount(unread.length);
      },
    );
    return () => unsubscribe();
  }, [user, adminData]);

  const [expandedAllowedCourses, setExpandedAllowedCourses] = useState([]);

  useEffect(() => {
    if (!adminData || adminData.role === "admin") {
      setExpandedAllowedCourses(adminData?.allowedCourses || []);
      return;
    }

    const fetchAndExpandCourses = async () => {
      try {
        const cgSnap = await getDocs(collection(db, "calendar_groups"));
        let expanded = [...(adminData.allowedCourses || [])];

        cgSnap.docs.forEach((docSnap) => {
          const baseId = docSnap.id;
          const includedLinks = docSnap.data().includedLinks || [];

          if (expanded.some((c) => c.replace(/\//g, "") === baseId)) {
            expanded = [...expanded, ...includedLinks];
          }
        });

        setExpandedAllowedCourses([...new Set(expanded)]);
      } catch (err) {
        console.error("Error expanding allowed courses", err);
        setExpandedAllowedCourses(adminData.allowedCourses || []);
      }
    };

    fetchAndExpandCourses();
  }, [adminData]);

  useEffect(() => {
    if (!user || !adminData) return;
    const isPotteryOrFull =
      adminData.role === "admin" ||
      (adminData.role === "course_admin" &&
        [...(adminData.allowedCourses || []), ...expandedAllowedCourses].some(
          (c) => c.toLowerCase().includes("pottery"),
        ));
    if (!isPotteryOrFull) return;

    const unsubscribe = onSnapshot(
      collection(db, "studio_shopping_list"),
      (snap) => setShoppingListCount(snap.size),
    );
    return () => unsubscribe();
  }, [user, adminData, expandedAllowedCourses]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (error) {
      alert("Login failed: " + error.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSetDefaultTab = () => {
    localStorage.setItem("adminDefaultTab", activeTab);
    setDefaultTab(activeTab);
  };

  const TabBadge = ({ count }) => {
    if (count <= 0) return null;
    return (
      <span
        style={{
          backgroundColor: "#9960a8",
          color: "#fffce3",
          fontSize: "10px",
          fontWeight: "bold",
          padding: "2px 6px",
          borderRadius: "10px",
          marginLeft: "6px",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          minWidth: "18px",
          height: "18px",
          lineHeight: 1,
        }}
      >
        {count}
      </span>
    );
  };

  if (checkingRole && !user)
    return (
      <div style={{ ...loginWrapperStyle, backgroundColor: "#fffce3" }}>
        <Loader2 className="spinner" size={40} color="#caaff3" />
      </div>
    );

  if (!user || !adminData) {
    return (
      <div style={{ ...loginWrapperStyle, backgroundColor: "#fffce3" }}>
        <Header
          currentLang={currentLang}
          setCurrentLang={setCurrentLang}
          isMenuOpen={isMenuOpen}
          onMenuToggle={setIsMenuOpen}
        />
        <form
          onSubmit={handleLogin}
          style={{
            ...loginCardStyle(isMobile),
            backgroundColor: "#fdf8e1",
            border: "1px solid rgba(28, 7, 0, 0.05)",
          }}
        >
          <div style={{ textAlign: "center", marginBottom: "2rem" }}>
            <Lock
              size={isMobile ? 32 : 40}
              color="#caaff3"
              style={{ marginBottom: "1rem" }}
            />
            <h1
              style={{
                fontFamily: "Harmond-SemiBoldCondensed",
                fontSize: "2rem",
                color: "#1c0700",
              }}
            >
              {labels.loginTitle}
            </h1>
          </div>
          <label style={labelStyle}>{labels.email}</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={{
              ...inputStyle,
              backgroundColor: "rgba(255, 252, 227, 0.4)",
              border: "1px solid rgba(28, 7, 0, 0.1)",
              marginBottom: "1.2rem",
            }}
            required
          />
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "baseline",
            }}
          >
            <label style={labelStyle}>{labels.password}</label>
            <button
              type="button"
              onClick={() => email && sendPasswordResetEmail(auth, email)}
              style={forgotLinkStyle}
            >
              {labels.forgot}
            </button>
          </div>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={{
              ...inputStyle,
              backgroundColor: "rgba(255, 252, 227, 0.4)",
              border: "1px solid rgba(28, 7, 0, 0.1)",
              marginBottom: "2rem",
            }}
            required
          />
          <button type="submit" disabled={isLoading} style={btnStyle}>
            {isLoading ? (
              <Loader2 className="spinner" size={18} />
            ) : (
              labels.signIn
            )}
          </button>
        </form>
      </div>
    );
  }

  const isFullAdmin = adminData.role === "admin";

  // Helper: checks if user is admin OR a course_admin allowed to pottery courses
  const canSeePotteryTools =
    isFullAdmin ||
    (adminData.role === "course_admin" &&
      [...(adminData.allowedCourses || []), ...expandedAllowedCourses].some(
        (course) => course.toLowerCase().includes("pottery"),
      ));

  const visibleGroups =
    navConfig?.groups
      .map((group) => ({
        ...group,
        items: group.items.filter((itemKey) => {
          const meta = TAB_META[itemKey];
          if (!meta) return false;
          // Override visibility for firing and studio inventory tabs
          if (itemKey === "firing" || itemKey === "inventory") {
            return canSeePotteryTools;
          }
          return meta.adminOnly ? isFullAdmin : true;
        }),
      }))
      .filter((g) => g.items.length > 0) || [];

  return (
    <div
      style={{
        padding: isMobile ? "100px 1rem 2rem" : "140px 4vw 4vw",
        minHeight: "100vh",
        fontFamily: "Satoshi",
        color: "#1c0700",
        backgroundColor: "#fffce3",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <Header
        currentLang={currentLang}
        setCurrentLang={setCurrentLang}
        isMenuOpen={isMenuOpen}
        onMenuToggle={setIsMenuOpen}
      />
      <header style={{ ...headerStyle(isMobile), marginBottom: "2rem" }}>
        <div style={{ flex: 1 }}>
          <h1
            style={{
              fontFamily: "Harmond-SemiBoldCondensed",
              fontSize: isMobile ? "2rem" : "3.5rem",
              marginBottom: "0.2rem",
            }}
          >
            Atelier Management
          </h1>
          <div style={{ display: "flex", gap: "15px", alignItems: "center" }}>
            <p style={{ opacity: 0.5, fontSize: "0.75rem" }}>
              {isFullAdmin ? labels.fullAdmin : labels.courseAdmin}:{" "}
              {adminData?.firstName || user.email}
            </p>
            <button
              onClick={() =>
                isCustomizingNav ? handleSaveNav() : setIsCustomizingNav(true)
              }
              style={{
                background: isCustomizingNav
                  ? "#4e5f28"
                  : "rgba(202, 175, 243, 0.2)",
                color: isCustomizingNav ? "#fffce3" : "#9960a8",
                border: "none",
                borderRadius: "100px",
                padding: "4px 12px",
                fontSize: isMobile ? "8px" : "11px",
                fontWeight: isMobile ? "500" : "600",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "5px",
              }}
            >
              {isCustomizingNav ? <Check size={14} /> : <Settings size={14} />}{" "}
              {isCustomizingNav ? labels.save : labels.customize}
            </button>
          </div>
        </div>
      </header>

      {isCustomizingNav ? (
        <div
          style={{
            backgroundColor: "rgba(28, 7, 0, 0.03)",
            padding: "2rem",
            borderRadius: "24px",
            animation: "fadeIn 0.3s ease",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr",
              gap: "2rem",
            }}
          >
            {navConfig.groups.map((group, gIdx) => {
              const uniformColor = getGroupUniformColor(group.items);
              return (
                <div
                  key={group.id}
                  style={{
                    backgroundColor: "#fefce6",
                    padding: "1.5rem",
                    borderRadius: "16px",
                    boxShadow: "0 4px 12px rgba(0,0,0,0.05)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      marginBottom: "1rem",
                    }}
                  >
                    <div style={{ flex: 1 }}>
                      <label
                        style={{
                          fontSize: "10px",
                          fontWeight: "900",
                          opacity: 0.5,
                        }}
                      >
                        {labels.groupName} (EN / DE)
                      </label>
                      <div
                        style={{
                          display: "flex",
                          gap: "5px",
                          marginTop: "5px",
                        }}
                      >
                        <input
                          style={{ ...inputStyle, padding: "8px" }}
                          value={group.name.en}
                          onChange={(e) =>
                            updateGroupName(gIdx, "en", e.target.value)
                          }
                        />
                        <input
                          style={{ ...inputStyle, padding: "8px" }}
                          value={group.name.de}
                          onChange={(e) =>
                            updateGroupName(gIdx, "de", e.target.value)
                          }
                        />
                      </div>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: "5px",
                        marginLeft: "10px",
                      }}
                    >
                      <label
                        style={{
                          fontSize: "8px",
                          fontWeight: "900",
                          opacity: 0.5,
                        }}
                      >
                        {labels.setGroupColor}
                      </label>
                      <div style={{ position: "relative" }}>
                        <Paintbrush
                          size={14}
                          style={{
                            position: "absolute",
                            pointerEvents: "none",
                            top: "5px",
                            left: "5px",
                            opacity: 0.5,
                          }}
                        />
                        <input
                          type="color"
                          value={uniformColor || "#caaff3"}
                          onChange={(e) =>
                            updateGroupColor(gIdx, e.target.value)
                          }
                          style={{
                            width: "24px",
                            height: "24px",
                            border: "none",
                            background: "none",
                            cursor: "pointer",
                          }}
                        />
                      </div>
                      <button
                        onClick={() => deleteGroup(gIdx)}
                        style={{
                          border: "none",
                          background: "rgba(255, 77, 77, 0.1)",
                          color: "#ff4d4d",
                          padding: "5px",
                          borderRadius: "6px",
                          cursor: "pointer",
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (
                        !dragOverTarget ||
                        dragOverTarget.groupIdx !== gIdx ||
                        dragOverTarget.itemIdx !== null
                      ) {
                        setDragOverTarget({ groupIdx: gIdx, itemIdx: null });
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleDropTab(gIdx, null);
                    }}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px",
                      minHeight: "56px",
                      border:
                        dragOverTarget?.groupIdx === gIdx &&
                        dragOverTarget?.itemIdx === null
                          ? "2px dashed #9960a8"
                          : uniformColor
                            ? `2px solid ${uniformColor}`
                            : "2px dashed transparent",
                      backgroundColor:
                        dragOverTarget?.groupIdx === gIdx &&
                        dragOverTarget?.itemIdx === null
                          ? "rgba(202, 175, 243, 0.12)"
                          : "transparent",
                      padding: uniformColor ? "10px" : "4px",
                      borderRadius: "12px",
                      transition: "all 0.15s ease",
                    }}
                  >
                    {group.items.length === 0 && (
                      <div
                        style={{
                          padding: "14px",
                          textAlign: "center",
                          fontSize: "12px",
                          opacity: 0.45,
                          fontWeight: "600",
                          border: "1px dashed rgba(28, 7, 0, 0.15)",
                          borderRadius: "10px",
                        }}
                      >
                        {currentLang === "de"
                          ? "Tab hierher ziehen"
                          : "Drop tab here"}
                      </div>
                    )}
                    {group.items.map((item, iIdx) => {
                      const settings = navConfig.tabSettings?.[item] || {};
                      const defaultEn =
                        ALL_LABELS.en[defaultTabKeys[item]] || item;
                      const defaultDe =
                        ALL_LABELS.de[defaultTabKeys[item]] || item;
                      const isDraggingThis =
                        draggedTab?.groupIdx === gIdx &&
                        draggedTab?.itemIdx === iIdx;
                      const isDragOverThis =
                        dragOverTarget?.groupIdx === gIdx &&
                        dragOverTarget?.itemIdx === iIdx;

                      return (
                        <div
                          key={item}
                          draggable
                          onDragStart={(e) => {
                            // Prevent accidental drag when selecting text inside inputs
                            if (e.target.tagName === "INPUT") {
                              e.preventDefault();
                              return;
                            }
                            e.dataTransfer.effectAllowed = "move";
                            setDraggedTab({
                              groupIdx: gIdx,
                              itemIdx: iIdx,
                              item,
                            });
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (
                              dragOverTarget?.groupIdx !== gIdx ||
                              dragOverTarget?.itemIdx !== iIdx
                            ) {
                              setDragOverTarget({
                                groupIdx: gIdx,
                                itemIdx: iIdx,
                              });
                            }
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleDropTab(gIdx, iIdx);
                          }}
                          onDragEnd={() => {
                            setDraggedTab(null);
                            setDragOverTarget(null);
                          }}
                          style={{
                            display: "flex",
                            alignItems: isMobile ? "flex-start" : "center",
                            gap: "10px",
                            padding: "10px",
                            backgroundColor: isDragOverThis
                              ? "rgba(202, 175, 243, 0.22)"
                              : "rgba(255, 252, 227, 0.55)",
                            border: isDragOverThis
                              ? "2px dashed #9960a8"
                              : uniformColor
                                ? "1px solid rgba(28, 7, 0, 0.08)"
                                : `2px solid ${settings.color || "#caaff3"}`,
                            borderRadius: "10px",
                            opacity: isDraggingThis ? 0.4 : 1,
                            cursor: "grab",
                            transition: "all 0.15s ease",
                          }}
                        >
                          <GripVertical
                            size={16}
                            style={{
                              opacity: 0.45,
                              marginTop: isMobile ? "10px" : "0",
                              flexShrink: 0,
                              cursor: "grab",
                            }}
                          />
                          <div
                            style={{
                              flex: 1,
                              display: "flex",
                              flexDirection: isMobile ? "column" : "row",
                              gap: "6px",
                              minWidth: 0,
                            }}
                          >
                            <input
                              draggable={false}
                              onMouseDown={(e) => e.stopPropagation()}
                              placeholder={`EN: ${defaultEn}`}
                              value={settings.name?.en || ""}
                              onChange={(e) =>
                                updateTabName(item, "en", e.target.value)
                              }
                              style={{
                                ...inputStyle,
                                padding: "8px",
                                fontSize: "12px",
                                height: "auto",
                                width: "100%",
                              }}
                            />
                            <input
                              draggable={false}
                              onMouseDown={(e) => e.stopPropagation()}
                              placeholder={`DE: ${defaultDe}`}
                              value={settings.name?.de || ""}
                              onChange={(e) =>
                                updateTabName(item, "de", e.target.value)
                              }
                              style={{
                                ...inputStyle,
                                padding: "8px",
                                fontSize: "12px",
                                height: "auto",
                                width: "100%",
                              }}
                            />
                          </div>
                          <div
                            style={{
                              display: "flex",
                              flexDirection: isMobile ? "column" : "row",
                              gap: "8px",
                              alignItems: "center",
                              flexShrink: 0,
                            }}
                          >
                            <input
                              type="color"
                              value={settings.color || "#caaff3"}
                              onChange={(e) =>
                                updateTabColor(item, e.target.value)
                              }
                              style={{
                                width: "24px",
                                height: "24px",
                                border: "none",
                                background: "none",
                                cursor: "pointer",
                              }}
                            />
                            <div style={{ display: "flex", gap: "4px" }}>
                              <button
                                type="button"
                                onClick={() => moveItem(gIdx, iIdx, "up")}
                                style={{
                                  border: "none",
                                  background: "rgba(28, 7, 0, 0.07)",
                                  borderRadius: "6px",
                                  cursor: "pointer",
                                  padding: "4px",
                                  display: "flex",
                                }}
                              >
                                <ArrowUp size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveItem(gIdx, iIdx, "down")}
                                style={{
                                  border: "none",
                                  background: "rgba(28, 7, 0, 0.07)",
                                  borderRadius: "6px",
                                  cursor: "pointer",
                                  padding: "4px",
                                  display: "flex",
                                }}
                              >
                                <ArrowDown size={14} />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            <button
              onClick={addGroup}
              style={{
                height: "fit-content",
                border: "2px dashed rgba(78, 95, 40, 0.2)",
                color: "#4e5f28",
                padding: "2rem",
                borderRadius: "16px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "10px",
                background: "none",
                cursor: "pointer",
              }}
            >
              <PlusCircle size={32} /> {labels.addGroup}
            </button>
          </div>
        </div>
      ) : isCompactNav ? (
        <div
          style={{ marginBottom: "1.5rem", position: "relative", zIndex: 100 }}
        >
          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              style={{
                flex: 1,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "14px 20px",
                backgroundColor:
                  navConfig?.tabSettings?.[activeTab]?.color || "#caaff3",
                borderRadius: "16px",
                border: "none",
                color: "#1c0700",
                fontWeight: "800",
              }}
            >
              <div
                style={{ display: "flex", alignItems: "center", gap: "12px" }}
              >
                {TAB_META[activeTab]?.icon}{" "}
                {getTabLabel(activeTab, currentLang)}
                {activeTab === "rental" && (
                  <TabBadge count={pendingRentalCount} />
                )}
                {activeTab === "messages" && (
                  <TabBadge count={pendingMessageCount} />
                )}
                {activeTab === "inventory" && (
                  <TabBadge count={shoppingListCount} />
                )}
              </div>
              {isMobileMenuOpen ? (
                <ChevronUp size={20} />
              ) : (
                <ChevronDown size={20} />
              )}
            </button>
            <button
              onClick={handleSetDefaultTab}
              style={{
                padding: "14px",
                borderRadius: "16px",
                border: "1px solid rgba(28, 7, 0, 0.1)",
                backgroundColor:
                  defaultTab === activeTab
                    ? "rgba(153, 96, 168, 0.1)"
                    : "#fdf8e1",
                color: defaultTab === activeTab ? "#9960a8" : "#1c070040",
                display: "flex",
                alignItems: "center",
              }}
            >
              <Pin
                size={20}
                fill={defaultTab === activeTab ? "#9960a8" : "none"}
              />
            </button>
          </div>
          {isMobileMenuOpen && (
            <div
              style={{
                marginTop: "8px",
                backgroundColor: "#fdf8e1",
                borderRadius: "24px",
                padding: "12px",
                border: "1px solid rgba(28, 7, 0, 0.1)",
                boxShadow: "0 12px 40px rgba(0,0,0,0.12)",
                maxHeight: "65vh",
                overflowY: "auto",
                display: "flex",
                flexDirection: "column",
                gap: "1.5rem",
              }}
            >
              {visibleGroups.map((group) => {
                const uniformColor = getGroupUniformColor(group.items);
                return (
                  <div
                    key={group.id}
                    style={{
                      border: uniformColor
                        ? `2px solid ${uniformColor}`
                        : "none",
                      borderRadius: "16px",
                      padding: uniformColor ? "8px" : "0",
                    }}
                  >
                    <p
                      style={{
                        fontSize: "0.65rem",
                        fontWeight: "900",
                        textTransform: "uppercase",
                        color: "#4e5f28",
                        opacity: 0.6,
                        marginBottom: "8px",
                        paddingLeft: "8px",
                      }}
                    >
                      {group.name[currentLang || "en"]}
                    </p>
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "4px",
                      }}
                    >
                      {group.items.map((tabKey) => {
                        const tabColor =
                          navConfig?.tabSettings?.[tabKey]?.color || "#caaff3";
                        return (
                          <button
                            key={tabKey}
                            onClick={() => {
                              setActiveTab(tabKey);
                              setIsMobileMenuOpen(false);
                            }}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "12px",
                              width: "100%",
                              padding: "12px 16px",
                              borderRadius: "12px",
                              border: uniformColor
                                ? "none"
                                : `2px solid ${tabColor}`,
                              backgroundColor:
                                activeTab === tabKey ? tabColor : "transparent",
                              color: "#1c0700",
                              fontWeight: activeTab === tabKey ? "800" : "500",
                              fontSize: "0.95rem",
                              textAlign: "left",
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "12px",
                                flex: 1,
                              }}
                            >
                              {TAB_META[tabKey].icon}{" "}
                              {getTabLabel(tabKey, currentLang)}
                            </div>
                            {tabKey === "rental" && (
                              <TabBadge count={pendingRentalCount} />
                            )}
                            {tabKey === "messages" && (
                              <TabBadge count={pendingMessageCount} />
                            )}
                            {tabKey === "inventory" && (
                              <TabBadge count={shoppingListCount} />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <>
          <div
            className="custom-x-scrollbar"
            style={{
              width: "100%",
              overflowX: "auto",
              paddingBottom: "12px", // Slight increase to fit the scrollbar nicely
              marginBottom: "1rem",
              display: "flex",
              gap: "clamp(0.5rem, 1.5vw, 1.5rem)", // Responsive gap between groups
            }}
          >
            {visibleGroups.map((group) => {
              const uniformColor = getGroupUniformColor(group.items);
              return (
                <div
                  key={group.id}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "clamp(4px, 0.6vw, 8px)", // Responsive vertical gap
                    flexShrink: 0, // CRITICAL: Forces tabs to keep their shape and trigger the scrollbar
                  }}
                >
                  <span
                    style={{
                      fontSize: "clamp(8px, 0.7vw, 9px)", // Responsive label font
                      fontWeight: "900",
                      textTransform: "uppercase",
                      opacity: 0.4,
                      marginLeft: "12px",
                    }}
                  >
                    {group.name[currentLang || "en"]}
                  </span>
                  <div
                    style={{
                      ...tabContainerStyle,
                      backgroundColor: "rgba(28, 7, 0, 0.04)",
                      borderRadius: "100px",
                      padding: "clamp(2px, 0.4vw, 4px)", // Responsive padding
                      display: "flex",
                      gap: "clamp(2px, 0.4vw, 4px)", // Responsive gap between buttons
                      border: uniformColor
                        ? `2px solid ${uniformColor}`
                        : "none",
                    }}
                  >
                    {group.items.map((tabKey) => {
                      const tabColor =
                        navConfig?.tabSettings?.[tabKey]?.color || "#caaff3";
                      return (
                        <button
                          key={tabKey}
                          onClick={() => setActiveTab(tabKey)}
                          style={{
                            ...tabButtonStyle(activeTab === tabKey),
                            backgroundColor:
                              activeTab === tabKey ? tabColor : "transparent",
                            border: uniformColor
                              ? "none"
                              : `2px solid ${tabColor}`,
                            borderRadius: "100px",
                            color: "#1c0700",
                            display: "flex",
                            alignItems: "center",
                            whiteSpace: "nowrap", // Keep text on one line
                            gap: "clamp(4px, 0.6vw, 8px)", // Responsive icon gap
                            padding:
                              "clamp(6px, 0.8vw, 10px) clamp(10px, 1.2vw, 16px)", // Responsive button padding
                            fontSize: "clamp(12px, 0.9vw, 14px)", // Responsive button text
                          }}
                        >
                          {/* Force icons to shrink slightly on smaller desktop screens */}
                          <div
                            style={{
                              display: "flex",
                              transform: "scale(clamp(0.85, 1vw, 1))",
                            }}
                          >
                            {TAB_META[tabKey].icon}
                          </div>
                          {getTabLabel(tabKey, currentLang)}
                          {tabKey === "rental" && (
                            <TabBadge count={pendingRentalCount} />
                          )}
                          {tabKey === "messages" && (
                            <TabBadge count={pendingMessageCount} />
                          )}
                          {tabKey === "inventory" && (
                            <TabBadge count={shoppingListCount} />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              marginBottom: "1.5rem",
            }}
          >
            <button
              onClick={handleSetDefaultTab}
              style={{
                background: "none",
                border: "none",
                color: defaultTab === activeTab ? "#9960a8" : "#4e5f28",
                cursor: "pointer",
                fontSize: "0.8rem",
                display: "flex",
                alignItems: "center",
                gap: "6px",
                fontWeight: "700",
                opacity: defaultTab === activeTab ? 1 : 0.6,
                padding: "4px 8px",
                borderRadius: "8px",
                backgroundColor:
                  defaultTab === activeTab
                    ? "rgba(202, 175, 243, 0.15)"
                    : "transparent",
              }}
            >
              <Pin
                size={14}
                fill={defaultTab === activeTab ? "#9960a8" : "none"}
              />{" "}
              {defaultTab === activeTab
                ? labels.defaultView
                : labels.setDefault}
            </button>
          </div>
        </>
      )}

      <div style={{ animation: "fadeIn 0.4s ease-out" }}>
        {activeTab === "events" && (
          <EventsTab
            isMobile={isMobile}
            currentLang={currentLang}
            userRole={adminData.role}
            allowedCourses={expandedAllowedCourses}
          />
        )}
        {activeTab === "profiles" && isFullAdmin && (
          <ProfilesTab
            isMobile={isMobile}
            currentUserRole={adminData.role}
            currentLang={currentLang}
          />
        )}
        {activeTab === "course-management" && (
          <PricingTab
            isMobile={isMobile}
            userRole={adminData.role}
            allowedCourses={expandedAllowedCourses}
            currentLang={currentLang}
          />
        )}
        {activeTab === "calendars" && (
          <CalendarsTab isMobile={isMobile} currentLang={currentLang} />
        )}
        {activeTab === "schedule" && (
          <ScheduleTab
            isMobile={isMobile}
            userRole={adminData.role}
            allowedCourses={expandedAllowedCourses}
            currentLang={currentLang}
          />
        )}
        {activeTab === "promotions" && (
          <PromotionsTab
            isMobile={isMobile}
            currentLang={currentLang}
            userRole={adminData.role}
            allowedCourses={expandedAllowedCourses}
          />
        )}
        {activeTab === "reminders" && (
          <RemindersTab
            isMobile={isMobile}
            userRole={adminData.role}
            allowedCourses={expandedAllowedCourses}
            currentLang={currentLang}
          />
        )}
        {activeTab === "terms" && (
          <TermsTab
            isMobile={isMobile}
            userRole={adminData.role}
            allowedCourses={expandedAllowedCourses}
            currentLang={currentLang}
          />
        )}
        {activeTab === "emails" && (
          <EmailTemplatesTab isMobile={isMobile} currentLang={currentLang} />
        )}
        {isFullAdmin && (
          <>
            {activeTab === "pack-codes" && (
              <PackCodesTab isMobile={isMobile} currentLang={currentLang} />
            )}
            {activeTab === "messages" && (
              <MessagesTab isMobile={isMobile} currentLang={currentLang} />
            )}
            {activeTab === "rental" && (
              <RentalTab isMobile={isMobile} currentLang={currentLang} />
            )}
            {activeTab === "payment-overview" && (
              <PaymentOverviewTab currentLang={currentLang} />
            )}
          </>
        )}
        {activeTab === "firing" && canSeePotteryTools && (
          <FiringTab isMobile={isMobile} currentLang={currentLang} />
        )}
        {activeTab === "inventory" && canSeePotteryTools && (
          <InventoryTab
            isMobile={isMobile}
            currentLang={currentLang}
            user={user}
            adminData={adminData}
          />
        )}
        {activeTab === "printer" && isFullAdmin && (
          <PrinterTab
            isMobile={isMobile}
            currentLang={currentLang}
            adminData={adminData}
          />
        )}
      </div>

      <style>{` 
        @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } } 
        .hide-scrollbar::-webkit-scrollbar { display: none; } 
        .hide-scrollbar { -ms-overflow-style: none; scrollbar-width: none; } 
        
        /* Custom Horizontal Scrollbar */
        .custom-x-scrollbar::-webkit-scrollbar { height: 6px; }
        .custom-x-scrollbar::-webkit-scrollbar-track { background: rgba(28, 7, 0, 0.05); border-radius: 10px; }
        .custom-x-scrollbar::-webkit-scrollbar-thumb { background: rgba(153, 96, 168, 0.4); border-radius: 10px; }
        .custom-x-scrollbar::-webkit-scrollbar-thumb:hover { background: rgba(153, 96, 168, 0.8); }
        
        .spinner { animation: spin 1s linear infinite; } 
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } } 
      `}</style>
    </div>
  );
}
