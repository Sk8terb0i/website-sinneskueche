import React, { useState, useEffect } from "react";
import { db } from "../../firebase";
import { collection, getDocs, doc, setDoc } from "firebase/firestore";
import { planets } from "../../data/planets";
import { useRef } from "react";
import {
  Tag,
  Save,
  Loader2,
  Users,
  Eye,
  EyeOff,
  CreditCard,
  Plus,
  Trash2,
  Star,
  Clock,
  ShieldAlert,
  ChevronUp,
  ChevronDown,
} from "lucide-react";
import {
  sectionTitleStyle,
  cardStyle,
  labelStyle,
  inputStyle,
  btnStyle,
  toggleContainerStyle,
  toggleOptionStyle,
} from "./AdminStyles";
import { useDialog } from "../../contexts/DialogContext";

export default function PricingTab({
  isMobile,
  userRole,
  allowedCourses = [],
  currentLang,
}) {
  const { showAlert } = useDialog();
  const [priceData, setPriceData] = useState({});
  const [savingPriceId, setSavingPriceId] = useState(null);
  const [selectedCourse, setSelectedCourse] = useState("");
  const [calendarGroups, setCalendarGroups] = useState({});
  const [isCourseDropdownOpen, setIsCourseDropdownOpen] = useState(false);
  const [openPrereqDropdown, setOpenPrereqDropdown] = useState(null);
  const courseDropdownRef = useRef(null);

  const [newEventEn, setNewEventEn] = useState("");
  const [newEventDe, setNewEventDe] = useState("");
  const [newEventCap, setNewEventCap] = useState("");
  const [newEventPrice, setNewEventPrice] = useState("");
  const [newEventMandatory, setNewEventMandatory] = useState(false);
  const [newEventFreePack, setNewEventFreePack] = useState(false);
  const [newEventIsPopupText, setNewEventIsPopupText] = useState(false);
  const [newEventIntroId, setNewEventIntroId] = useState("");
  const [newEventInfoEn, setNewEventInfoEn] = useState("");
  const [newEventInfoDe, setNewEventInfoDe] = useState("");
  const [newEventTimeSlots, setNewEventTimeSlots] = useState([
    { startTime: "", endTime: "", capacity: "", dayOfWeek: "all" },
  ]);

  const isFullAdmin = userRole === "admin";
  const courseSettingsCollection = collection(db, "course_settings");

  const labels = {
    en: {
      title: "Course Management",
      restricted: "(Restricted)",
      selectCourse: "Select Course to Manage",
      noCourses: "No courses assigned",
      path: "Path:",
      visible: "Visible",
      hidden: "Hidden",
      baseType: "Base Pricing Type",
      sessionBased: "Session Based",
      timeBased: "Time Based",
      price: "Price",
      singlePrice: "Single Price",
      mins: "Mins",
      enablePacks: "Enable Session Packs",
      limitPacks: "Limit users to 1 ticket per day",
      size: "Size",
      priceChf: "Price (CHF)",
      addPack: "Add Pack Option",
      limitCap: "Limit Max Students",
      addons: "Session Add-ons",
      nameEn: "Name (EN)",
      nameDe: "Name (DE)",
      infoTextMode: "Info Text",
      popupTextMode: "Pop-up Text",
      infoEn: "Info Text (EN)",
      infoDe: "Info Text (DE)",
      popupEn: "Pop-up Text (EN)",
      popupDe: "Pop-up Text (DE)",
      cap: "Cap",
      addonPrice: "+ CHF",
      newAddonEn: "New Add-on (EN)",
      newAddonDe: "New Add-on (DE)",
      mandatoryFirstTimers: "Mandatory for first-timers",
      freeWithPack: "Free with Session Pack",
      requiresIntro: "Prerequisite:",
      timeSlots: "Time Slots",
      startTime: "Start Time",
      endTime: "End Time",
      day: "Day",
      allDays: "All Days",
      addSlot: "Add Slot",
      addAddon: "Create Add-on",
      saving: "Saving Updates...",
      save: "Save Course Settings",
      errNames: "Please provide both English and German names.",
    },
    de: {
      title: "Kursverwaltung",
      restricted: "(Eingeschränkt)",
      selectCourse: "Kurs zur Verwaltung auswählen",
      noCourses: "Keine Kurse zugewiesen",
      path: "Pfad:",
      visible: "Sichtbar",
      hidden: "Versteckt",
      baseType: "Preismodell",
      sessionBased: "Pro Session",
      timeBased: "Nach Zeit",
      price: "Preis",
      singlePrice: "Einzelpreis",
      mins: "Min.",
      enablePacks: "Session-Packs aktivieren",
      limitPacks: "Nutzer auf 1 Ticket pro Tag beschränken",
      size: "Größe",
      priceChf: "Preis (CHF)",
      addPack: "Paket hinzufügen",
      limitCap: "Maximale Teilnehmerzahl",
      addons: "Session Extras",
      nameEn: "Name (EN)",
      nameDe: "Name (DE)",
      infoTextMode: "Info-Text",
      popupTextMode: "Pop-up-Text",
      infoEn: "Info-Text (EN)",
      infoDe: "Info-Text (DE)",
      popupEn: "Pop-up-Text (EN)",
      popupDe: "Pop-up-Text (DE)",
      cap: "Max",
      addonPrice: "+ CHF",
      newAddonEn: "Neues Extra (EN)",
      newAddonDe: "Neues Extra (DE)",
      mandatoryFirstTimers: "Obligatorisch für Erstbesucher:innen",
      freeWithPack: "Gratis mit Kurspaket",
      requiresIntro: "Voraussetzung:",
      timeSlots: "Zeitslots",
      startTime: "Startzeit",
      endTime: "Endzeit",
      day: "Tag",
      allDays: "Alle Tage",
      addSlot: "Slot hinzufügen",
      addAddon: "Extra Erstellen",
      saving: "Speichern...",
      save: "Kurseinstellungen speichern",
      errNames: "Bitte sowohl englischen als auch deutschen Namen angeben.",
    },
  }[currentLang || "en"];

  const [availableCourses, setAvailableCourses] = useState([]);

  useEffect(() => {
    const fetchCourses = async () => {
      const base = Array.from(
        new Map(
          planets
            .filter((p) => p.type === "courses")
            .flatMap((p) => p.courses || [])
            .filter((c) => c.link)
            .map((course) => [course.link, course]),
        ).values(),
      );
      try {
        const snap = await getDocs(collection(db, "custom_courses"));
        const custom = snap.docs.map((d) => ({
          link: d.data().link,
          text: { en: d.data().nameEn, de: d.data().nameDe },
        }));
        const combined = [...base, ...custom];
        setAvailableCourses(
          combined.filter(
            (c) => isFullAdmin || allowedCourses.includes(c.link),
          ),
        );
      } catch (err) {
        setAvailableCourses(
          base.filter((c) => isFullAdmin || allowedCourses.includes(c.link)),
        );
      }
    };
    fetchCourses();
  }, [userRole, allowedCourses, isFullAdmin]);

  useEffect(() => {
    if (availableCourses.length > 0 && !selectedCourse) {
      setSelectedCourse(availableCourses[0].link.replace(/\//g, ""));
    }
  }, [availableCourses, selectedCourse]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        courseDropdownRef.current &&
        !courseDropdownRef.current.contains(event.target)
      ) {
        setIsCourseDropdownOpen(false);
      }
      if (!event.target.closest("[data-prereq-dropdown]")) {
        setOpenPrereqDropdown(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const fetchGroups = async () => {
      try {
        const cgSnap = await getDocs(collection(db, "calendar_groups"));
        const cgMap = {};
        cgSnap.docs.forEach(
          (d) => (cgMap[d.id] = d.data().includedLinks || []),
        );
        setCalendarGroups(cgMap);
      } catch (error) {
        console.error("Error fetching groups:", error);
      }
    };
    fetchGroups();
    fetchPrices();
  }, []);

  const fetchPrices = async () => {
    try {
      const snap = await getDocs(courseSettingsCollection);
      const prices = {};
      snap.docs.forEach((doc) => {
        prices[doc.id] = doc.data();
      });
      setPriceData(prices);
    } catch (error) {
      console.error("Error fetching prices:", error);
    }
  };

  const handlePriceChange = (courseId, field, value) => {
    setPriceData((prev) => ({
      ...prev,
      [courseId]: { ...prev[courseId], [field]: value },
    }));
  };

  const addPackOption = (courseId) => {
    const currentPacks = priceData[courseId]?.packs || [];
    handlePriceChange(courseId, "packs", [
      ...currentPacks,
      { size: "5", price: "" },
    ]);
  };

  const updatePackOption = (courseId, index, field, value) => {
    const updatedPacks = [...(priceData[courseId]?.packs || [])];
    updatedPacks[index][field] = value;
    handlePriceChange(courseId, "packs", updatedPacks);
  };

  const removePackOption = (courseId, index) => {
    const updatedPacks = (priceData[courseId]?.packs || []).filter(
      (_, i) => i !== index,
    );
    handlePriceChange(courseId, "packs", updatedPacks);
  };

  const handleNewTimeSlotChange = (index, field, value) => {
    const updated = [...newEventTimeSlots];
    updated[index][field] = value;
    setNewEventTimeSlots(updated);
  };

  const addNewTimeSlot = () => {
    setNewEventTimeSlots([
      ...newEventTimeSlots,
      { startTime: "", endTime: "", capacity: "", dayOfWeek: "all" },
    ]);
  };

  const removeNewTimeSlot = (index) => {
    setNewEventTimeSlots(newEventTimeSlots.filter((_, i) => i !== index));
  };

  const updateExistingTimeSlot = (courseId, eventId, index, field, value) => {
    const currentEvents = priceData[courseId]?.specialEvents || [];
    const updatedEvents = currentEvents.map((ev) => {
      if (ev.id === eventId) {
        const newSlots = [...(ev.timeSlots || [])];
        newSlots[index] = { ...newSlots[index], [field]: value };
        return { ...ev, timeSlots: newSlots };
      }
      return ev;
    });
    handlePriceChange(courseId, "specialEvents", updatedEvents);
  };

  const addExistingTimeSlot = (courseId, eventId) => {
    const currentEvents = priceData[courseId]?.specialEvents || [];
    const updatedEvents = currentEvents.map((ev) => {
      if (ev.id === eventId) {
        return {
          ...ev,
          timeSlots: [
            ...(ev.timeSlots || []),
            { startTime: "", endTime: "", capacity: "", dayOfWeek: "all" },
          ],
        };
      }
      return ev;
    });
    handlePriceChange(courseId, "specialEvents", updatedEvents);
  };

  const removeExistingTimeSlot = (courseId, eventId, index) => {
    const currentEvents = priceData[courseId]?.specialEvents || [];
    const updatedEvents = currentEvents.map((ev) => {
      if (ev.id === eventId) {
        return {
          ...ev,
          timeSlots: (ev.timeSlots || []).filter((_, i) => i !== index),
        };
      }
      return ev;
    });
    handlePriceChange(courseId, "specialEvents", updatedEvents);
  };

  const addSpecialEvent = (courseId) => {
    if (!newEventEn.trim() || !newEventDe.trim()) {
      showAlert(labels.errNames, { isDanger: true });
      return;
    }
    const currentEvents = priceData[courseId]?.specialEvents || [];

    const parsedTimeSlots = newEventTimeSlots
      .filter((t) => t.startTime || t.endTime)
      .map((t) => ({
        startTime: t.startTime?.trim() || "",
        endTime: t.endTime?.trim() || "",
        capacity: parseInt(t.capacity?.toString().trim() || "0") || 0,
        dayOfWeek: t.dayOfWeek || "all",
      }));

    handlePriceChange(courseId, "specialEvents", [
      ...currentEvents,
      {
        id: Date.now().toString(),
        nameEn: newEventEn.trim(),
        nameDe: newEventDe.trim(),
        infoEn: newEventInfoEn.trim(),
        infoDe: newEventInfoDe.trim(),
        capacity: newEventCap || null,
        price: newEventPrice || null,
        isMandatory: newEventMandatory,
        freeWithPack: newEventFreePack,
        isPopupText: newEventIsPopupText,
        requiresIntroId: newEventIntroId || null,
        timeSlots: parsedTimeSlots,
      },
    ]);

    setNewEventEn("");
    setNewEventDe("");
    setNewEventInfoEn("");
    setNewEventInfoDe("");
    setNewEventCap("");
    setNewEventPrice("");
    setNewEventMandatory(false);
    setNewEventFreePack(false);
    setNewEventIsPopupText(false);
    setNewEventIntroId("");
    setNewEventTimeSlots([
      { startTime: "", endTime: "", capacity: "", dayOfWeek: "all" },
    ]);
  };

  const updateSpecialEvent = (courseId, eventId, field, value) => {
    const currentEvents = priceData[courseId]?.specialEvents || [];
    const updatedEvents = currentEvents.map((ev) =>
      ev.id === eventId ? { ...ev, [field]: value } : ev,
    );
    handlePriceChange(courseId, "specialEvents", updatedEvents);
  };

  const removeSpecialEvent = (courseId, eventId) => {
    const currentEvents = priceData[courseId]?.specialEvents || [];
    handlePriceChange(
      courseId,
      "specialEvents",
      currentEvents.filter((e) => e.id !== eventId),
    );
  };

  const moveSpecialEvent = (courseId, index, direction) => {
    const currentEvents = [...(priceData[courseId]?.specialEvents || [])];
    if (index + direction < 0 || index + direction >= currentEvents.length)
      return;

    const temp = currentEvents[index];
    currentEvents[index] = currentEvents[index + direction];
    currentEvents[index + direction] = temp;

    handlePriceChange(courseId, "specialEvents", currentEvents);
  };

  const savePrice = async (courseId, fallbackName) => {
    setSavingPriceId(courseId);
    const isPerHour = priceData[courseId]?.isPerHour ?? false;

    try {
      const validPacks = (priceData[courseId]?.packs || []).filter(
        (p) => p.size !== "" && p.price !== "",
      );

      const dataToSave = {
        // Ensure we preserve existing values if only one field was edited
        nameEn: priceData[courseId]?.nameEn || activeCourse.text.en,
        nameDe: priceData[courseId]?.nameDe || activeCourse.text.de,
        priceSingle: priceData[courseId]?.priceSingle || "",
        priceFull: validPacks[0]?.price || "",
        packSize: validPacks[0]?.size || "10",
        packs: validPacks,
        duration: isPerHour ? priceData[courseId]?.duration || "" : "",
        hasPack: priceData[courseId]?.hasPack ?? false,
        limitOnePerDay: priceData[courseId]?.limitOnePerDay ?? true,
        isPerHour: isPerHour,
        hasCapacity: priceData[courseId]?.hasCapacity ?? false,
        capacity: priceData[courseId]?.capacity || "",
        isVisible: priceData[courseId]?.isVisible ?? true,
        isRequestOnly: priceData[courseId]?.isRequestOnly ?? false,
        courseName: priceData[courseId]?.nameEn || fallbackName,
        specialEvents: priceData[courseId]?.specialEvents || [],
        updatedAt: new Date().toISOString(),
      };
      await setDoc(doc(db, "course_settings", courseId), dataToSave, {
        merge: true,
      });
      await fetchPrices();
    } catch (error) {
      await showAlert("Error saving: " + error.message, { isDanger: true });
    } finally {
      setSavingPriceId(null);
    }
  };

  const activeCourse = availableCourses.find(
    (c) => c.link.replace(/\//g, "") === selectedCourse,
  );

  return (
    <section
      style={{ maxWidth: "800px", margin: "0 auto", paddingBottom: "5rem" }}
    >
      <h3 style={sectionTitleStyle}>
        <Tag size={18} /> {labels.title} {!isFullAdmin && labels.restricted}
      </h3>

      <div style={{ display: "flex", flexDirection: "column", gap: "2rem" }}>
        <div
          style={{
            backgroundColor: "#fdf8e1",
            padding: "1.5rem",
            borderRadius: "16px",
            border: "1px solid rgba(28, 7, 0, 0.05)",
          }}
        >
          <label style={labelStyle}>{labels.selectCourse}</label>

          <div style={{ position: "relative" }} ref={courseDropdownRef}>
            <div
              onClick={() => setIsCourseDropdownOpen(!isCourseDropdownOpen)}
              style={{
                ...inputStyle,
                backgroundColor: "rgba(202, 175, 243, 0.1)",
                cursor: "pointer",
                marginBottom: 0,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                userSelect: "none",
                fontWeight: "600",
              }}
            >
              <span>
                {(() => {
                  const active = availableCourses.find(
                    (c) => c.link.replace(/\//g, "") === selectedCourse,
                  );
                  const custom = priceData[selectedCourse];
                  return (
                    custom?.[`name${currentLang === "en" ? "En" : "De"}`] ||
                    active?.text[currentLang || "en"] ||
                    labels.noCourses
                  );
                })()}
              </span>
              <ChevronDown
                size={18}
                style={{
                  transform: isCourseDropdownOpen
                    ? "rotate(180deg)"
                    : "rotate(0deg)",
                  transition: "transform 0.2s ease",
                  color: "#9960a8",
                }}
              />
            </div>

            {isCourseDropdownOpen && (
              <div
                className="custom-scrollbar"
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
                  maxHeight: "350px",
                  overflowY: "auto",
                  padding: "8px",
                }}
              >
                {(() => {
                  const renderedLinks = new Set();

                  const groups = Array.from(
                    new Map(
                      planets
                        .filter((p) => p.type === "courses")
                        .flatMap((p) => p.courses || [])
                        .filter((c) => c.link)
                        .map((c) => [c.link, c]),
                    ).values(),
                  )
                    .filter(
                      (base) =>
                        isFullAdmin || allowedCourses.includes(base.link),
                    )
                    .map((base) => {
                      const baseId = base.link.replace(/\//g, "");
                      const includedLinks = calendarGroups[baseId] || [
                        base.link,
                      ];
                      const groupOptions = includedLinks
                        .map((l) =>
                          availableCourses.find((ac) => ac.link === l),
                        )
                        .filter(Boolean);

                      if (groupOptions.length === 0) return null;

                      includedLinks.forEach((l) => renderedLinks.add(l));

                      return (
                        <div key={baseId} style={{ marginBottom: "8px" }}>
                          <div
                            style={{
                              fontSize: "0.65rem",
                              fontWeight: "900",
                              textTransform: "uppercase",
                              color: "#4e5f28",
                              padding: "8px 12px 4px 12px",
                              opacity: 0.6,
                            }}
                          >
                            {base.text[currentLang || "en"]} Group
                          </div>
                          {groupOptions.map((opt) => {
                            const optId = opt.link.replace(/\//g, "");
                            const isSelected = selectedCourse === optId;
                            return (
                              <div
                                key={optId}
                                onClick={() => {
                                  setSelectedCourse(optId);
                                  setNewEventEn("");
                                  setNewEventDe("");
                                  setNewEventInfoEn("");
                                  setNewEventInfoDe("");
                                  setNewEventCap("");
                                  setNewEventPrice("");
                                  setNewEventMandatory(false);
                                  setNewEventFreePack(false);
                                  setNewEventIntroId("");
                                  setNewEventTimeSlots([
                                    {
                                      startTime: "",
                                      endTime: "",
                                      capacity: "",
                                      dayOfWeek: "all",
                                    },
                                  ]);
                                  setIsCourseDropdownOpen(false);
                                }}
                                style={{
                                  padding: "10px 12px",
                                  borderRadius: "8px",
                                  cursor: "pointer",
                                  backgroundColor: isSelected
                                    ? "rgba(202, 175, 243, 0.2)"
                                    : "transparent",
                                  color: isSelected ? "#9960a8" : "#1c0700",
                                  fontWeight: isSelected ? "bold" : "normal",
                                  transition: "background-color 0.2s",
                                  fontSize: "0.9rem",
                                  display: "flex",
                                  flexDirection: "column",
                                }}
                              >
                                <span>{opt.text[currentLang || "en"]}</span>
                                {opt.link !== base.link && (
                                  <span
                                    style={{
                                      fontSize: "0.65rem",
                                      opacity: 0.5,
                                      fontFamily: "monospace",
                                    }}
                                  >
                                    {opt.link}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      );
                    });

                  const ungrouped = availableCourses.filter(
                    (ac) => !renderedLinks.has(ac.link),
                  );
                  if (ungrouped.length > 0) {
                    groups.push(
                      <div key="ungrouped" style={{ marginBottom: "8px" }}>
                        <div
                          style={{
                            fontSize: "0.65rem",
                            fontWeight: "900",
                            textTransform: "uppercase",
                            color: "#c0392b",
                            padding: "8px 12px 4px 12px",
                            opacity: 0.8,
                          }}
                        >
                          Unassigned Sub-Courses
                        </div>
                        {ungrouped.map((opt) => {
                          const optId = opt.link.replace(/\//g, "");
                          const isSelected = selectedCourse === optId;
                          return (
                            <div
                              key={optId}
                              onClick={() => {
                                setSelectedCourse(optId);
                                setNewEventEn("");
                                setNewEventDe("");
                                setNewEventCap("");
                                setNewEventPrice("");
                                setNewEventMandatory(false);
                                setNewEventFreePack(false);
                                setNewEventIntroId("");
                                setNewEventTimeSlots([
                                  {
                                    startTime: "",
                                    endTime: "",
                                    capacity: "",
                                    dayOfWeek: "all",
                                  },
                                ]);
                                setIsCourseDropdownOpen(false);
                              }}
                              style={{
                                padding: "10px 12px",
                                borderRadius: "8px",
                                cursor: "pointer",
                                backgroundColor: isSelected
                                  ? "rgba(202, 175, 243, 0.2)"
                                  : "transparent",
                                color: isSelected ? "#9960a8" : "#1c0700",
                                fontWeight: isSelected ? "bold" : "normal",
                                transition: "background-color 0.2s",
                                fontSize: "0.9rem",
                                display: "flex",
                                flexDirection: "column",
                              }}
                            >
                              <span>{opt.text[currentLang || "en"]}</span>
                              <span
                                style={{
                                  fontSize: "0.65rem",
                                  opacity: 0.5,
                                  fontFamily: "monospace",
                                }}
                              >
                                {opt.link}
                              </span>
                            </div>
                          );
                        })}
                      </div>,
                    );
                  }

                  return groups;
                })()}
              </div>
            )}
          </div>
        </div>

        {activeCourse && (
          <div
            key={selectedCourse}
            style={{
              ...cardStyle,
              flexDirection: "column",
              alignItems: "stretch",
              gap: "1.5rem",
              padding: isMobile ? "1.5rem" : "2rem",
              borderLeft:
                (priceData[selectedCourse]?.isVisible ?? true)
                  ? "6px solid #caaff3"
                  : "6px solid #ccc",
              backgroundColor:
                (priceData[selectedCourse]?.isVisible ?? true)
                  ? "#fdf8e1"
                  : "#f5f5f5",
            }}
          >
            {/* Top Visibility & Pricing Settings */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "1rem",
                borderBottom: "1px solid rgba(28,7,0,0.05)",
                paddingBottom: "1rem",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <span
                  style={{
                    fontSize: "0.7rem",
                    opacity: 0.5,
                    fontWeight: "bold",
                    textTransform: "uppercase",
                  }}
                >
                  {labels.path} {activeCourse.link}
                </span>
                <div
                  style={{
                    ...toggleContainerStyle,
                    width: "fit-content",
                    padding: "2px",
                  }}
                >
                  <div
                    onClick={() =>
                      handlePriceChange(selectedCourse, "isVisible", true)
                    }
                    style={{
                      ...toggleOptionStyle,
                      padding: "6px 12px",
                      fontSize: "0.7rem",
                      backgroundColor:
                        (priceData[selectedCourse]?.isVisible ?? true)
                          ? "#caaff3"
                          : "transparent",
                    }}
                  >
                    <Eye size={14} /> {!isMobile && labels.visible}
                  </div>
                  <div
                    onClick={() =>
                      handlePriceChange(selectedCourse, "isVisible", false)
                    }
                    style={{
                      ...toggleOptionStyle,
                      padding: "6px 12px",
                      fontSize: "0.7rem",
                      backgroundColor: !(
                        priceData[selectedCourse]?.isVisible ?? true
                      )
                        ? "#666"
                        : "transparent",
                      color: !(priceData[selectedCourse]?.isVisible ?? true)
                        ? "white"
                        : "inherit",
                    }}
                  >
                    <EyeOff size={14} /> {!isMobile && labels.hidden}
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: isMobile ? "column" : "row",
                  gap: "10px",
                }}
              >
                <div style={{ flex: 1 }}>
                  <label
                    style={{ ...labelStyle, fontSize: "0.65rem", opacity: 0.6 }}
                  >
                    {labels.nameEn}
                  </label>
                  <input
                    style={{ ...inputStyle, marginBottom: 0 }}
                    value={
                      priceData[selectedCourse]?.nameEn ?? activeCourse.text.en
                    }
                    onChange={(e) =>
                      handlePriceChange(
                        selectedCourse,
                        "nameEn",
                        e.target.value,
                      )
                    }
                    placeholder="Course Name (EN)"
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label
                    style={{ ...labelStyle, fontSize: "0.65rem", opacity: 0.6 }}
                  >
                    {labels.nameDe}
                  </label>
                  <input
                    style={{ ...inputStyle, marginBottom: 0 }}
                    value={
                      priceData[selectedCourse]?.nameDe ?? activeCourse.text.de
                    }
                    onChange={(e) =>
                      handlePriceChange(
                        selectedCourse,
                        "nameDe",
                        e.target.value,
                      )
                    }
                    placeholder="Kursname (DE)"
                  />
                </div>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: isMobile ? "column" : "row",
                gap: "1.5rem",
              }}
            >
              <div style={{ flex: 1 }}>
                <label
                  style={{
                    ...labelStyle,
                    fontSize: "0.75rem",
                    marginBottom: "8px",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  <CreditCard size={14} /> {labels.baseType}
                </label>
                <div
                  style={{
                    ...toggleContainerStyle,
                    padding: "2px",
                    width: "100%",
                  }}
                >
                  <div
                    onClick={() =>
                      handlePriceChange(selectedCourse, "isPerHour", false)
                    }
                    style={{
                      ...toggleOptionStyle,
                      flex: 1,
                      padding: "8px",
                      fontSize: "0.75rem",
                      backgroundColor: !(
                        priceData[selectedCourse]?.isPerHour ?? false
                      )
                        ? "#caaff3"
                        : "transparent",
                    }}
                  >
                    {labels.sessionBased}
                  </div>
                  <div
                    onClick={() =>
                      handlePriceChange(selectedCourse, "isPerHour", true)
                    }
                    style={{
                      ...toggleOptionStyle,
                      flex: 1,
                      padding: "8px",
                      fontSize: "0.75rem",
                      backgroundColor:
                        (priceData[selectedCourse]?.isPerHour ?? false)
                          ? "#caaff3"
                          : "transparent",
                    }}
                  >
                    {labels.timeBased}
                  </div>
                </div>
              </div>
              <div style={{ flex: 1, display: "flex", gap: "10px" }}>
                <div style={{ flex: 2 }}>
                  <label style={{ ...labelStyle, fontSize: "0.75rem" }}>
                    {(priceData[selectedCourse]?.isPerHour ?? false)
                      ? labels.price
                      : labels.singlePrice}
                  </label>
                  <input
                    style={inputStyle}
                    placeholder="45 CHF"
                    value={priceData[selectedCourse]?.priceSingle || ""}
                    onChange={(e) =>
                      handlePriceChange(
                        selectedCourse,
                        "priceSingle",
                        e.target.value,
                      )
                    }
                  />
                </div>
                {(priceData[selectedCourse]?.isPerHour ?? false) && (
                  <div style={{ flex: 1 }}>
                    <label style={{ ...labelStyle, fontSize: "0.75rem" }}>
                      {labels.mins}
                    </label>
                    <input
                      type="number"
                      style={inputStyle}
                      value={priceData[selectedCourse]?.duration || ""}
                      onChange={(e) =>
                        handlePriceChange(
                          selectedCourse,
                          "duration",
                          e.target.value,
                        )
                      }
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Packs Toggle */}
            <div
              style={{
                backgroundColor: "rgba(202, 175, 243, 0.05)",
                padding: "16px",
                borderRadius: "16px",
                border: "1px solid rgba(28,7,0,0.05)",
              }}
            >
              <label
                style={{
                  ...labelStyle,
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  cursor: "pointer",
                  marginBottom:
                    (priceData[selectedCourse]?.hasPack ?? false) ? "1rem" : 0,
                }}
              >
                <input
                  type="checkbox"
                  checked={priceData[selectedCourse]?.hasPack ?? false}
                  onChange={(e) =>
                    handlePriceChange(
                      selectedCourse,
                      "hasPack",
                      e.target.checked,
                    )
                  }
                />
                {labels.enablePacks}
              </label>

              {(priceData[selectedCourse]?.hasPack ?? false) && (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "16px",
                  }}
                >
                  <label
                    style={{
                      ...labelStyle,
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      cursor: "pointer",
                      fontSize: "0.8rem",
                      opacity: 0.8,
                      backgroundColor: "rgba(255, 255, 255, 0.5)",
                      padding: "8px 12px",
                      borderRadius: "8px",
                      margin: 0,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={
                        priceData[selectedCourse]?.limitOnePerDay ?? true
                      }
                      onChange={(e) =>
                        handlePriceChange(
                          selectedCourse,
                          "limitOnePerDay",
                          e.target.checked,
                        )
                      }
                    />
                    {labels.limitPacks}
                  </label>
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "12px",
                    }}
                  >
                    {(priceData[selectedCourse]?.packs || []).map(
                      (pack, idx) => (
                        <div
                          key={idx}
                          style={{
                            display: "flex",
                            gap: "10px",
                            alignItems: "flex-end",
                          }}
                        >
                          <div style={{ flex: 1 }}>
                            <label
                              style={{
                                fontSize: "0.6rem",
                                fontWeight: "bold",
                                textTransform: "uppercase",
                                opacity: 0.5,
                              }}
                            >
                              {labels.size}
                            </label>
                            <input
                              type="number"
                              style={{
                                ...inputStyle,
                                padding: "8px",
                                marginBottom: 0,
                              }}
                              value={pack.size}
                              onChange={(e) =>
                                updatePackOption(
                                  selectedCourse,
                                  idx,
                                  "size",
                                  e.target.value,
                                )
                              }
                            />
                          </div>
                          <div style={{ flex: 2 }}>
                            <label
                              style={{
                                fontSize: "0.6rem",
                                fontWeight: "bold",
                                textTransform: "uppercase",
                                opacity: 0.5,
                              }}
                            >
                              {labels.priceChf}
                            </label>
                            <input
                              placeholder="200"
                              style={{
                                ...inputStyle,
                                padding: "8px",
                                marginBottom: 0,
                              }}
                              value={pack.price}
                              onChange={(e) =>
                                updatePackOption(
                                  selectedCourse,
                                  idx,
                                  "price",
                                  e.target.value,
                                )
                              }
                            />
                          </div>
                          <button
                            onClick={() =>
                              removePackOption(selectedCourse, idx)
                            }
                            style={{
                              background: "none",
                              border: "none",
                              color: "#c0392b",
                              padding: "10px",
                              cursor: "pointer",
                            }}
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      ),
                    )}
                    <button
                      onClick={() => addPackOption(selectedCourse)}
                      style={{
                        ...btnStyle,
                        width: "fit-content",
                        padding: "8px 16px",
                        backgroundColor: "rgba(255,255,255,0.5)",
                        color: "#1c0700",
                        border: "1px dashed #caaff3",
                        fontSize: "0.8rem",
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                      }}
                    >
                      <Plus size={14} /> {labels.addPack}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Capacity Toggle */}
            <div
              style={{
                backgroundColor: "rgba(78, 95, 40, 0.05)",
                padding: "12px",
                borderRadius: "12px",
                border:
                  (priceData[selectedCourse]?.hasCapacity ?? false)
                    ? "1px solid #4e5f28"
                    : "1px solid rgba(28,7,0,0.05)",
              }}
            >
              <label
                style={{
                  ...labelStyle,
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  cursor: "pointer",
                  color:
                    (priceData[selectedCourse]?.hasCapacity ?? false)
                      ? "#4e5f28"
                      : "inherit",
                  marginBottom:
                    (priceData[selectedCourse]?.hasCapacity ?? false)
                      ? "12px"
                      : 0,
                }}
              >
                <input
                  type="checkbox"
                  checked={priceData[selectedCourse]?.hasCapacity ?? false}
                  onChange={(e) =>
                    handlePriceChange(
                      selectedCourse,
                      "hasCapacity",
                      e.target.checked,
                    )
                  }
                />
                {labels.limitCap}
              </label>
              {(priceData[selectedCourse]?.hasCapacity ?? false) && (
                <div style={{ position: "relative" }}>
                  <input
                    type="number"
                    style={{ ...inputStyle, padding: "8px 8px 8px 32px" }}
                    value={priceData[selectedCourse]?.capacity || ""}
                    onChange={(e) =>
                      handlePriceChange(
                        selectedCourse,
                        "capacity",
                        e.target.value,
                      )
                    }
                  />
                  <Users
                    size={14}
                    style={{
                      position: "absolute",
                      left: "10px",
                      top: "50%",
                      transform: "translateY(-50%)",
                      opacity: 0.4,
                    }}
                  />
                </div>
              )}
            </div>

            {/* Request Mode Toggle */}
            <div
              style={{
                backgroundColor: "rgba(78, 95, 40, 0.05)",
                padding: "12px",
                borderRadius: "12px",
                marginTop: "12px",
                border: "1px solid rgba(28,7,0,0.05)",
              }}
            >
              <label
                style={{
                  ...labelStyle,
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  cursor: "pointer",
                  margin: 0,
                }}
              >
                <input
                  type="checkbox"
                  checked={priceData[selectedCourse]?.isRequestOnly ?? false}
                  onChange={(e) =>
                    handlePriceChange(
                      selectedCourse,
                      "isRequestOnly",
                      e.target.checked,
                    )
                  }
                />
                {currentLang === "en"
                  ? "Request Only Mode (No upfront payment)"
                  : "Nur auf Anfrage (Keine Vorauszahlung)"}
              </label>
            </div>

            {/* ADD-ONS SECTION */}
            <div
              style={{
                backgroundColor: "rgba(202, 175, 243, 0.06)",
                padding: isMobile ? "14px" : "18px",
                borderRadius: "16px",
                border: "1px solid rgba(28,7,0,0.06)",
              }}
            >
              <label
                style={{
                  ...labelStyle,
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  marginBottom: "14px",
                  opacity: 0.85,
                }}
              >
                <Star size={14} color="#9960a8" /> {labels.addons}
              </label>

              {(() => {
                const subLabelStyle = {
                  display: "block",
                  fontSize: "0.65rem",
                  fontWeight: "800",
                  textTransform: "uppercase",
                  letterSpacing: "0.4px",
                  color: "#1c0700",
                  opacity: 0.55,
                  marginBottom: "4px",
                };

                const creamInput = {
                  ...inputStyle,
                  backgroundColor: "#fffce3",
                  border: "1px solid rgba(28, 7, 0, 0.1)",
                  marginBottom: 0,
                  fontSize: "0.85rem",
                };

                const renderPrereqDropdown = (
                  dropdownKey,
                  selectedId,
                  onSelect,
                  excludeId = null,
                ) => {
                  const isOpen = openPrereqDropdown === dropdownKey;
                  const options = (
                    priceData[selectedCourse]?.specialEvents || []
                  ).filter((other) => other.id !== excludeId);
                  const selectedObj = options.find((o) => o.id === selectedId);
                  const displayText = selectedObj
                    ? currentLang === "en"
                      ? selectedObj.nameEn
                      : selectedObj.nameDe || selectedObj.nameEn
                    : currentLang === "en"
                      ? "None"
                      : "Keine";

                  return (
                    <div
                      data-prereq-dropdown="true"
                      style={{ position: "relative", width: "100%" }}
                    >
                      <label style={subLabelStyle}>
                        {labels.requiresIntro}
                      </label>
                      <div
                        onClick={() =>
                          setOpenPrereqDropdown(isOpen ? null : dropdownKey)
                        }
                        style={{
                          ...creamInput,
                          padding: "8px 12px",
                          cursor: "pointer",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          userSelect: "none",
                          fontSize: "0.8rem",
                          fontWeight: selectedObj ? "600" : "400",
                        }}
                      >
                        <span
                          style={{
                            opacity: selectedObj ? 1 : 0.6,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {displayText}
                        </span>
                        <ChevronDown
                          size={15}
                          style={{
                            transform: isOpen
                              ? "rotate(180deg)"
                              : "rotate(0deg)",
                            transition: "transform 0.2s ease",
                            color: "#9960a8",
                            flexShrink: 0,
                          }}
                        />
                      </div>

                      {isOpen && (
                        <div
                          className="custom-scrollbar"
                          style={{
                            position: "absolute",
                            top: "100%",
                            left: 0,
                            right: 0,
                            marginTop: "6px",
                            backgroundColor: "#fffce3",
                            border: "1px solid rgba(202, 175, 243, 0.5)",
                            borderRadius: "12px",
                            boxShadow: "0 10px 25px rgba(28, 7, 0, 0.12)",
                            zIndex: 60,
                            maxHeight: "200px",
                            overflowY: "auto",
                            padding: "6px",
                          }}
                        >
                          <div
                            onClick={() => {
                              onSelect("");
                              setOpenPrereqDropdown(null);
                            }}
                            style={{
                              padding: "8px 10px",
                              borderRadius: "8px",
                              cursor: "pointer",
                              fontSize: "0.8rem",
                              backgroundColor: !selectedId
                                ? "rgba(202, 175, 243, 0.25)"
                                : "transparent",
                              color: !selectedId ? "#9960a8" : "#1c0700",
                              fontWeight: !selectedId ? "700" : "400",
                            }}
                          >
                            {currentLang === "en" ? "None" : "Keine"}
                          </div>
                          {options.map((other) => {
                            const active = selectedId === other.id;
                            return (
                              <div
                                key={other.id}
                                onClick={() => {
                                  onSelect(other.id);
                                  setOpenPrereqDropdown(null);
                                }}
                                style={{
                                  padding: "8px 10px",
                                  borderRadius: "8px",
                                  cursor: "pointer",
                                  fontSize: "0.8rem",
                                  backgroundColor: active
                                    ? "rgba(202, 175, 243, 0.25)"
                                    : "transparent",
                                  color: active ? "#9960a8" : "#1c0700",
                                  fontWeight: active ? "700" : "400",
                                }}
                              >
                                {currentLang === "en"
                                  ? other.nameEn
                                  : other.nameDe || other.nameEn}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                };

                return (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "16px",
                    }}
                  >
                    {/* Existing Add-ons List */}
                    {(priceData[selectedCourse]?.specialEvents || []).map(
                      (ev, evIdx) => (
                        <div
                          key={ev.id}
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            backgroundColor: "rgba(255, 252, 227, 0.65)",
                            padding: isMobile ? "14px" : "16px",
                            borderRadius: "14px",
                            border: "1px solid rgba(202, 175, 243, 0.45)",
                            gap: "14px",
                          }}
                        >
                          {/* Header Actions Bar */}
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              borderBottom: "1px solid rgba(28, 7, 0, 0.06)",
                              paddingBottom: "8px",
                            }}
                          >
                            <span
                              style={{
                                fontSize: "0.8rem",
                                fontWeight: "800",
                                color: "#9960a8",
                              }}
                            >
                              {currentLang === "en"
                                ? ev.nameEn || `Add-on #${evIdx + 1}`
                                : ev.nameDe || `Extra #${evIdx + 1}`}
                            </span>
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "4px",
                              }}
                            >
                              <button
                                onClick={() =>
                                  moveSpecialEvent(selectedCourse, evIdx, -1)
                                }
                                disabled={evIdx === 0}
                                style={{
                                  background: "none",
                                  border: "none",
                                  color: evIdx === 0 ? "#ccc" : "#9960a8",
                                  cursor: evIdx === 0 ? "default" : "pointer",
                                  padding: "4px",
                                  display: "flex",
                                }}
                              >
                                <ChevronUp size={16} />
                              </button>
                              <button
                                onClick={() =>
                                  moveSpecialEvent(selectedCourse, evIdx, 1)
                                }
                                disabled={
                                  evIdx ===
                                  (
                                    priceData[selectedCourse]?.specialEvents ||
                                    []
                                  ).length -
                                    1
                                }
                                style={{
                                  background: "none",
                                  border: "none",
                                  color:
                                    evIdx ===
                                    (
                                      priceData[selectedCourse]
                                        ?.specialEvents || []
                                    ).length -
                                      1
                                      ? "#ccc"
                                      : "#9960a8",
                                  cursor:
                                    evIdx ===
                                    (
                                      priceData[selectedCourse]
                                        ?.specialEvents || []
                                    ).length -
                                      1
                                      ? "default"
                                      : "pointer",
                                  padding: "4px",
                                  display: "flex",
                                }}
                              >
                                <ChevronDown size={16} />
                              </button>
                              <button
                                onClick={() =>
                                  removeSpecialEvent(selectedCourse, ev.id)
                                }
                                style={{
                                  background: "none",
                                  border: "none",
                                  color: "#c0392b",
                                  cursor: "pointer",
                                  padding: "4px",
                                  display: "flex",
                                }}
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </div>

                          {/* Basic Info Row */}
                          <div
                            style={{
                              display: "grid",
                              gridTemplateColumns: isMobile
                                ? "1fr"
                                : "2fr 2fr 1fr 1fr",
                              gap: "10px",
                            }}
                          >
                            <div>
                              <label style={subLabelStyle}>
                                {labels.nameEn}
                              </label>
                              <input
                                value={ev.nameEn || ""}
                                onChange={(e) =>
                                  updateSpecialEvent(
                                    selectedCourse,
                                    ev.id,
                                    "nameEn",
                                    e.target.value,
                                  )
                                }
                                placeholder={labels.nameEn}
                                style={{ ...creamInput, padding: "8px 12px" }}
                              />
                            </div>
                            <div>
                              <label style={subLabelStyle}>
                                {labels.nameDe}
                              </label>
                              <input
                                value={ev.nameDe || ""}
                                onChange={(e) =>
                                  updateSpecialEvent(
                                    selectedCourse,
                                    ev.id,
                                    "nameDe",
                                    e.target.value,
                                  )
                                }
                                placeholder={labels.nameDe}
                                style={{ ...creamInput, padding: "8px 12px" }}
                              />
                            </div>
                            <div
                              style={{
                                display: "grid",
                                gridTemplateColumns: isMobile
                                  ? "1fr 1fr"
                                  : "subgrid",
                                gridColumn: isMobile ? "auto" : "span 2",
                                gap: "10px",
                              }}
                            >
                              <div>
                                <label style={subLabelStyle}>
                                  {labels.cap}
                                </label>
                                <div style={{ position: "relative" }}>
                                  <input
                                    type="number"
                                    value={ev.capacity || ""}
                                    onChange={(e) =>
                                      updateSpecialEvent(
                                        selectedCourse,
                                        ev.id,
                                        "capacity",
                                        e.target.value,
                                      )
                                    }
                                    placeholder="0"
                                    style={{
                                      ...creamInput,
                                      padding: "8px 8px 8px 30px",
                                    }}
                                    title="Global Capacity (If no time slots used)"
                                  />
                                  <Users
                                    size={12}
                                    style={{
                                      position: "absolute",
                                      left: "10px",
                                      top: "50%",
                                      transform: "translateY(-50%)",
                                      opacity: 0.4,
                                    }}
                                  />
                                </div>
                              </div>
                              <div>
                                <label style={subLabelStyle}>
                                  {labels.addonPrice}
                                </label>
                                <div style={{ position: "relative" }}>
                                  <input
                                    type="number"
                                    value={ev.price || ""}
                                    onChange={(e) =>
                                      updateSpecialEvent(
                                        selectedCourse,
                                        ev.id,
                                        "price",
                                        e.target.value,
                                      )
                                    }
                                    placeholder="0"
                                    style={{
                                      ...creamInput,
                                      padding: "8px 8px 8px 30px",
                                    }}
                                  />
                                  <CreditCard
                                    size={12}
                                    style={{
                                      position: "absolute",
                                      left: "10px",
                                      top: "50%",
                                      transform: "translateY(-50%)",
                                      opacity: 0.4,
                                    }}
                                  />
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Info / Pop-up Text Row */}
                          <div
                            style={{
                              display: "flex",
                              flexDirection: "column",
                              gap: "8px",
                            }}
                          >
                            <div
                              style={{
                                ...toggleContainerStyle,
                                width: "fit-content",
                                padding: "2px",
                                backgroundColor: "rgba(202, 175, 243, 0.15)",
                              }}
                            >
                              <div
                                onClick={() =>
                                  updateSpecialEvent(
                                    selectedCourse,
                                    ev.id,
                                    "isPopupText",
                                    false,
                                  )
                                }
                                style={{
                                  ...toggleOptionStyle,
                                  padding: "5px 12px",
                                  fontSize: "0.7rem",
                                  backgroundColor: !ev.isPopupText
                                    ? "#caaff3"
                                    : "transparent",
                                }}
                              >
                                {labels.infoTextMode}
                              </div>
                              <div
                                onClick={() =>
                                  updateSpecialEvent(
                                    selectedCourse,
                                    ev.id,
                                    "isPopupText",
                                    true,
                                  )
                                }
                                style={{
                                  ...toggleOptionStyle,
                                  padding: "5px 12px",
                                  fontSize: "0.7rem",
                                  backgroundColor: ev.isPopupText
                                    ? "#caaff3"
                                    : "transparent",
                                }}
                              >
                                {labels.popupTextMode}
                              </div>
                            </div>

                            <div
                              style={{
                                display: "grid",
                                gridTemplateColumns: isMobile
                                  ? "1fr"
                                  : "1fr 1fr",
                                gap: "10px",
                              }}
                            >
                              <div>
                                <label style={subLabelStyle}>
                                  {ev.isPopupText
                                    ? labels.popupEn
                                    : labels.infoEn}
                                </label>
                                <textarea
                                  value={ev.infoEn || ""}
                                  onChange={(e) =>
                                    updateSpecialEvent(
                                      selectedCourse,
                                      ev.id,
                                      "infoEn",
                                      e.target.value,
                                    )
                                  }
                                  placeholder={
                                    ev.isPopupText
                                      ? labels.popupEn
                                      : labels.infoEn
                                  }
                                  rows={2}
                                  style={{
                                    ...creamInput,
                                    padding: "8px 12px",
                                    resize: "vertical",
                                    minHeight: "56px",
                                  }}
                                />
                              </div>
                              <div>
                                <label style={subLabelStyle}>
                                  {ev.isPopupText
                                    ? labels.popupDe
                                    : labels.infoDe}
                                </label>
                                <textarea
                                  value={ev.infoDe || ""}
                                  onChange={(e) =>
                                    updateSpecialEvent(
                                      selectedCourse,
                                      ev.id,
                                      "infoDe",
                                      e.target.value,
                                    )
                                  }
                                  placeholder={
                                    ev.isPopupText
                                      ? labels.popupDe
                                      : labels.infoDe
                                  }
                                  rows={2}
                                  style={{
                                    ...creamInput,
                                    padding: "8px 12px",
                                    resize: "vertical",
                                    minHeight: "56px",
                                  }}
                                />
                              </div>
                            </div>
                          </div>

                          {/* Rules & Prerequisites Section */}
                          <div
                            style={{
                              backgroundColor: "rgba(78, 95, 40, 0.05)",
                              padding: "12px 14px",
                              borderRadius: "10px",
                              border: "1px solid rgba(78, 95, 40, 0.08)",
                              display: "flex",
                              flexDirection: "column",
                              gap: "12px",
                            }}
                          >
                            {renderPrereqDropdown(
                              ev.id,
                              ev.requiresIntroId || "",
                              (val) =>
                                updateSpecialEvent(
                                  selectedCourse,
                                  ev.id,
                                  "requiresIntroId",
                                  val,
                                ),
                              ev.id,
                            )}
                            <div
                              style={{
                                display: "flex",
                                flexDirection: isMobile ? "column" : "row",
                                gap: isMobile ? "10px" : "18px",
                                flexWrap: "wrap",
                                paddingTop: "2px",
                              }}
                            >
                              <label
                                style={{
                                  ...labelStyle,
                                  fontSize: "0.75rem",
                                  margin: 0,
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "6px",
                                  cursor: "pointer",
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={ev.isMandatory || false}
                                  onChange={(e) =>
                                    updateSpecialEvent(
                                      selectedCourse,
                                      ev.id,
                                      "isMandatory",
                                      e.target.checked,
                                    )
                                  }
                                />
                                {labels.mandatoryFirstTimers}
                              </label>
                              <label
                                style={{
                                  ...labelStyle,
                                  fontSize: "0.75rem",
                                  margin: 0,
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "6px",
                                  cursor: "pointer",
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={ev.freeWithPack || false}
                                  onChange={(e) =>
                                    updateSpecialEvent(
                                      selectedCourse,
                                      ev.id,
                                      "freeWithPack",
                                      e.target.checked,
                                    )
                                  }
                                />
                                {labels.freeWithPack}
                              </label>
                            </div>
                          </div>

                          {/* Time Slots Area */}
                          <div
                            style={{
                              backgroundColor: "rgba(28, 7, 0, 0.025)",
                              border: "1px solid rgba(28, 7, 0, 0.06)",
                              padding: "12px 14px",
                              borderRadius: "10px",
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "6px",
                                marginBottom: "10px",
                              }}
                            >
                              <Clock size={14} color="#9960a8" />
                              <span
                                style={{
                                  fontSize: "0.75rem",
                                  fontWeight: "bold",
                                  color: "#9960a8",
                                  textTransform: "uppercase",
                                }}
                              >
                                {labels.timeSlots}
                              </span>
                            </div>
                            <div
                              style={{
                                display: "flex",
                                flexDirection: "column",
                                gap: "10px",
                              }}
                            >
                              {(ev.timeSlots || []).map((slot, sIdx) => (
                                <div
                                  key={sIdx}
                                  style={{
                                    display: "flex",
                                    gap: "8px",
                                    alignItems: "center",
                                    flexWrap: "wrap",
                                  }}
                                >
                                  <div
                                    style={{
                                      display: "flex",
                                      gap: "4px",
                                      flex: isMobile ? "1 1 100%" : "1.4",
                                      minWidth: "160px",
                                    }}
                                  >
                                    {[
                                      {
                                        v: "1",
                                        l: currentLang === "en" ? "Mo" : "Mo",
                                      },
                                      {
                                        v: "2",
                                        l: currentLang === "en" ? "Tu" : "Di",
                                      },
                                      {
                                        v: "3",
                                        l: currentLang === "en" ? "We" : "Mi",
                                      },
                                      {
                                        v: "4",
                                        l: currentLang === "en" ? "Th" : "Do",
                                      },
                                      {
                                        v: "5",
                                        l: currentLang === "en" ? "Fr" : "Fr",
                                      },
                                      {
                                        v: "6",
                                        l: currentLang === "en" ? "Sa" : "Sa",
                                      },
                                      {
                                        v: "0",
                                        l: currentLang === "en" ? "Su" : "So",
                                      },
                                    ].map((day) => {
                                      const isSelected = Array.isArray(
                                        slot.dayOfWeek,
                                      )
                                        ? slot.dayOfWeek.includes("all") ||
                                          slot.dayOfWeek.includes(day.v)
                                        : slot.dayOfWeek === "all" ||
                                          !slot.dayOfWeek ||
                                          slot.dayOfWeek === String(day.v);
                                      return (
                                        <div
                                          key={day.v}
                                          onClick={() => {
                                            let current = Array.isArray(
                                              slot.dayOfWeek,
                                            )
                                              ? slot.dayOfWeek
                                              : slot.dayOfWeek === "all" ||
                                                  !slot.dayOfWeek
                                                ? [
                                                    "1",
                                                    "2",
                                                    "3",
                                                    "4",
                                                    "5",
                                                    "6",
                                                    "0",
                                                  ]
                                                : [String(slot.dayOfWeek)];
                                            let next = current.includes(day.v)
                                              ? current.filter(
                                                  (d) => d !== day.v,
                                                )
                                              : [...current, day.v];
                                            if (
                                              next.length === 7 ||
                                              next.length === 0
                                            )
                                              next = "all";
                                            updateExistingTimeSlot(
                                              selectedCourse,
                                              ev.id,
                                              sIdx,
                                              "dayOfWeek",
                                              next,
                                            );
                                          }}
                                          style={{
                                            flex: 1,
                                            textAlign: "center",
                                            padding: "6px 0",
                                            backgroundColor: isSelected
                                              ? "#9960a8"
                                              : "#fffce3",
                                            color: isSelected
                                              ? "#fffce3"
                                              : "rgba(28, 7, 0, 0.35)",
                                            fontSize: "0.75rem",
                                            fontWeight: "bold",
                                            cursor: "pointer",
                                            borderRadius: "6px",
                                            border: `1px solid ${isSelected ? "#9960a8" : "rgba(28, 7, 0, 0.1)"}`,
                                            userSelect: "none",
                                          }}
                                        >
                                          {day.l}
                                        </div>
                                      );
                                    })}
                                  </div>
                                  <input
                                    type="time"
                                    value={slot.startTime || ""}
                                    onChange={(e) =>
                                      updateExistingTimeSlot(
                                        selectedCourse,
                                        ev.id,
                                        sIdx,
                                        "startTime",
                                        e.target.value,
                                      )
                                    }
                                    style={{
                                      ...creamInput,
                                      padding: "6px 10px",
                                      fontSize: "0.75rem",
                                      flex: 1,
                                      minWidth: "90px",
                                    }}
                                    title={labels.startTime}
                                  />
                                  <span
                                    style={{
                                      fontSize: "0.75rem",
                                      opacity: 0.5,
                                    }}
                                  >
                                    -
                                  </span>
                                  <input
                                    type="time"
                                    value={slot.endTime || ""}
                                    onChange={(e) =>
                                      updateExistingTimeSlot(
                                        selectedCourse,
                                        ev.id,
                                        sIdx,
                                        "endTime",
                                        e.target.value,
                                      )
                                    }
                                    style={{
                                      ...creamInput,
                                      padding: "6px 10px",
                                      fontSize: "0.75rem",
                                      flex: 1,
                                      minWidth: "90px",
                                    }}
                                    title={labels.endTime}
                                  />
                                  <div
                                    style={{
                                      position: "relative",
                                      flex: 0.8,
                                      minWidth: "75px",
                                    }}
                                  >
                                    <input
                                      type="number"
                                      value={slot.capacity || ""}
                                      onChange={(e) =>
                                        updateExistingTimeSlot(
                                          selectedCourse,
                                          ev.id,
                                          sIdx,
                                          "capacity",
                                          e.target.value,
                                        )
                                      }
                                      placeholder={labels.cap}
                                      style={{
                                        ...creamInput,
                                        padding: "6px 8px 6px 28px",
                                        fontSize: "0.75rem",
                                      }}
                                    />
                                    <Users
                                      size={12}
                                      style={{
                                        position: "absolute",
                                        left: "9px",
                                        top: "50%",
                                        transform: "translateY(-50%)",
                                        opacity: 0.4,
                                      }}
                                    />
                                  </div>
                                  <button
                                    onClick={() =>
                                      removeExistingTimeSlot(
                                        selectedCourse,
                                        ev.id,
                                        sIdx,
                                      )
                                    }
                                    style={{
                                      background: "none",
                                      border: "none",
                                      color: "#c0392b",
                                      cursor: "pointer",
                                      padding: "4px",
                                    }}
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              ))}
                              <button
                                onClick={() =>
                                  addExistingTimeSlot(selectedCourse, ev.id)
                                }
                                style={{
                                  background: "none",
                                  border: "1px dashed #caaff3",
                                  borderRadius: "8px",
                                  padding: "6px 10px",
                                  fontSize: "0.72rem",
                                  fontWeight: "600",
                                  color: "#9960a8",
                                  cursor: "pointer",
                                  width: "fit-content",
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "4px",
                                }}
                              >
                                <Plus size={12} /> {labels.addSlot}
                              </button>
                            </div>
                          </div>
                        </div>
                      ),
                    )}

                    {/* ADD NEW ADD-ON FORM */}
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "14px",
                        marginTop: "6px",
                        padding: isMobile ? "14px" : "16px",
                        backgroundColor: "rgba(202, 175, 243, 0.12)",
                        borderRadius: "16px",
                        border: "1px dashed #caaff3",
                      }}
                    >
                      <h5
                        style={{
                          margin: 0,
                          fontSize: "0.9rem",
                          color: "#9960a8",
                          display: "flex",
                          alignItems: "center",
                          gap: "6px",
                        }}
                      >
                        <Plus size={16} /> {labels.addAddon}
                      </h5>

                      {/* New Add-on Basic Info */}
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: isMobile
                            ? "1fr"
                            : "2fr 2fr 1fr 1fr",
                          gap: "10px",
                        }}
                      >
                        <div>
                          <label style={subLabelStyle}>{labels.nameEn}</label>
                          <input
                            value={newEventEn}
                            onChange={(e) => setNewEventEn(e.target.value)}
                            placeholder={labels.newAddonEn}
                            style={{ ...creamInput, padding: "9px 12px" }}
                          />
                        </div>
                        <div>
                          <label style={subLabelStyle}>{labels.nameDe}</label>
                          <input
                            value={newEventDe}
                            onChange={(e) => setNewEventDe(e.target.value)}
                            placeholder={labels.newAddonDe}
                            style={{ ...creamInput, padding: "9px 12px" }}
                          />
                        </div>
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: isMobile
                              ? "1fr 1fr"
                              : "subgrid",
                            gridColumn: isMobile ? "auto" : "span 2",
                            gap: "10px",
                          }}
                        >
                          <div>
                            <label style={subLabelStyle}>{labels.cap}</label>
                            <div style={{ position: "relative" }}>
                              <input
                                type="number"
                                value={newEventCap}
                                onChange={(e) => setNewEventCap(e.target.value)}
                                placeholder="0"
                                style={{
                                  ...creamInput,
                                  padding: "9px 8px 9px 30px",
                                }}
                              />
                              <Users
                                size={13}
                                style={{
                                  position: "absolute",
                                  left: "10px",
                                  top: "50%",
                                  transform: "translateY(-50%)",
                                  opacity: 0.4,
                                }}
                              />
                            </div>
                          </div>
                          <div>
                            <label style={subLabelStyle}>
                              {labels.addonPrice}
                            </label>
                            <div style={{ position: "relative" }}>
                              <input
                                type="number"
                                value={newEventPrice}
                                onChange={(e) =>
                                  setNewEventPrice(e.target.value)
                                }
                                placeholder="0"
                                style={{
                                  ...creamInput,
                                  padding: "9px 8px 9px 30px",
                                }}
                              />
                              <CreditCard
                                size={13}
                                style={{
                                  position: "absolute",
                                  left: "10px",
                                  top: "50%",
                                  transform: "translateY(-50%)",
                                  opacity: 0.4,
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* New Add-on Info / Pop-up Text */}
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "8px",
                        }}
                      >
                        <div
                          style={{
                            ...toggleContainerStyle,
                            width: "fit-content",
                            padding: "2px",
                            backgroundColor: "rgba(255, 252, 227, 0.7)",
                          }}
                        >
                          <div
                            onClick={() => setNewEventIsPopupText(false)}
                            style={{
                              ...toggleOptionStyle,
                              padding: "5px 12px",
                              fontSize: "0.7rem",
                              backgroundColor: !newEventIsPopupText
                                ? "#caaff3"
                                : "transparent",
                            }}
                          >
                            {labels.infoTextMode}
                          </div>
                          <div
                            onClick={() => setNewEventIsPopupText(true)}
                            style={{
                              ...toggleOptionStyle,
                              padding: "5px 12px",
                              fontSize: "0.7rem",
                              backgroundColor: newEventIsPopupText
                                ? "#caaff3"
                                : "transparent",
                            }}
                          >
                            {labels.popupTextMode}
                          </div>
                        </div>

                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr",
                            gap: "10px",
                          }}
                        >
                          <div>
                            <label style={subLabelStyle}>
                              {newEventIsPopupText
                                ? labels.popupEn
                                : labels.infoEn}
                            </label>
                            <textarea
                              value={newEventInfoEn}
                              onChange={(e) =>
                                setNewEventInfoEn(e.target.value)
                              }
                              placeholder={
                                newEventIsPopupText
                                  ? labels.popupEn
                                  : labels.infoEn
                              }
                              rows={2}
                              style={{
                                ...creamInput,
                                padding: "9px 12px",
                                resize: "vertical",
                                minHeight: "56px",
                              }}
                            />
                          </div>
                          <div>
                            <label style={subLabelStyle}>
                              {newEventIsPopupText
                                ? labels.popupDe
                                : labels.infoDe}
                            </label>
                            <textarea
                              value={newEventInfoDe}
                              onChange={(e) =>
                                setNewEventInfoDe(e.target.value)
                              }
                              placeholder={
                                newEventIsPopupText
                                  ? labels.popupDe
                                  : labels.infoDe
                              }
                              rows={2}
                              style={{
                                ...creamInput,
                                padding: "9px 12px",
                                resize: "vertical",
                                minHeight: "56px",
                              }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* New Add-on Rules */}
                      <div
                        style={{
                          backgroundColor: "rgba(255, 252, 227, 0.55)",
                          padding: "12px 14px",
                          borderRadius: "10px",
                          border: "1px solid rgba(28, 7, 0, 0.06)",
                          display: "flex",
                          flexDirection: "column",
                          gap: "12px",
                        }}
                      >
                        {renderPrereqDropdown("new", newEventIntroId, (val) =>
                          setNewEventIntroId(val),
                        )}
                        <div
                          style={{
                            display: "flex",
                            flexDirection: isMobile ? "column" : "row",
                            gap: isMobile ? "10px" : "18px",
                            flexWrap: "wrap",
                            paddingTop: "2px",
                          }}
                        >
                          <label
                            style={{
                              ...labelStyle,
                              fontSize: "0.75rem",
                              margin: 0,
                              display: "flex",
                              alignItems: "center",
                              gap: "6px",
                              cursor: "pointer",
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={newEventMandatory}
                              onChange={(e) =>
                                setNewEventMandatory(e.target.checked)
                              }
                            />
                            {labels.mandatoryFirstTimers}
                          </label>
                          <label
                            style={{
                              ...labelStyle,
                              fontSize: "0.75rem",
                              margin: 0,
                              display: "flex",
                              alignItems: "center",
                              gap: "6px",
                              cursor: "pointer",
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={newEventFreePack}
                              onChange={(e) =>
                                setNewEventFreePack(e.target.checked)
                              }
                            />
                            {labels.freeWithPack}
                          </label>
                        </div>
                      </div>

                      {/* New Add-on Time Slots */}
                      <div
                        style={{
                          backgroundColor: "rgba(255, 252, 227, 0.55)",
                          padding: "12px 14px",
                          borderRadius: "10px",
                          border: "1px solid rgba(28, 7, 0, 0.06)",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                            marginBottom: "10px",
                          }}
                        >
                          <Clock size={14} color="#9960a8" />
                          <span
                            style={{
                              fontSize: "0.75rem",
                              fontWeight: "bold",
                              color: "#9960a8",
                              textTransform: "uppercase",
                            }}
                          >
                            {labels.timeSlots}
                          </span>
                        </div>
                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: "10px",
                          }}
                        >
                          {newEventTimeSlots.map((slot, sIdx) => (
                            <div
                              key={sIdx}
                              style={{
                                display: "flex",
                                gap: "8px",
                                alignItems: "center",
                                flexWrap: "wrap",
                              }}
                            >
                              <div
                                style={{
                                  display: "flex",
                                  gap: "4px",
                                  flex: isMobile ? "1 1 100%" : "1.4",
                                  minWidth: "160px",
                                }}
                              >
                                {[
                                  {
                                    v: "1",
                                    l: currentLang === "en" ? "Mo" : "Mo",
                                  },
                                  {
                                    v: "2",
                                    l: currentLang === "en" ? "Tu" : "Di",
                                  },
                                  {
                                    v: "3",
                                    l: currentLang === "en" ? "We" : "Mi",
                                  },
                                  {
                                    v: "4",
                                    l: currentLang === "en" ? "Th" : "Do",
                                  },
                                  {
                                    v: "5",
                                    l: currentLang === "en" ? "Fr" : "Fr",
                                  },
                                  {
                                    v: "6",
                                    l: currentLang === "en" ? "Sa" : "Sa",
                                  },
                                  {
                                    v: "0",
                                    l: currentLang === "en" ? "Su" : "So",
                                  },
                                ].map((day) => {
                                  const isSelected = Array.isArray(
                                    slot.dayOfWeek,
                                  )
                                    ? slot.dayOfWeek.includes(day.v)
                                    : slot.dayOfWeek === "all" ||
                                      !slot.dayOfWeek ||
                                      slot.dayOfWeek === String(day.v);
                                  return (
                                    <div
                                      key={day.v}
                                      onClick={() => {
                                        let current = Array.isArray(
                                          slot.dayOfWeek,
                                        )
                                          ? slot.dayOfWeek
                                          : slot.dayOfWeek === "all" ||
                                              !slot.dayOfWeek
                                            ? [
                                                "1",
                                                "2",
                                                "3",
                                                "4",
                                                "5",
                                                "6",
                                                "0",
                                              ]
                                            : [String(slot.dayOfWeek)];
                                        let next = current.includes(day.v)
                                          ? current.filter((d) => d !== day.v)
                                          : [...current, day.v];
                                        if (
                                          next.length === 7 ||
                                          next.length === 0
                                        )
                                          next = ["all"];
                                        handleNewTimeSlotChange(
                                          sIdx,
                                          "dayOfWeek",
                                          next,
                                        );
                                      }}
                                      style={{
                                        flex: 1,
                                        textAlign: "center",
                                        padding: "6px 0",
                                        backgroundColor: isSelected
                                          ? "#9960a8"
                                          : "#fffce3",
                                        color: isSelected
                                          ? "#fffce3"
                                          : "rgba(28, 7, 0, 0.35)",
                                        fontSize: "0.75rem",
                                        fontWeight: "bold",
                                        cursor: "pointer",
                                        borderRadius: "6px",
                                        border: `1px solid ${isSelected ? "#9960a8" : "rgba(28, 7, 0, 0.1)"}`,
                                        userSelect: "none",
                                      }}
                                    >
                                      {day.l}
                                    </div>
                                  );
                                })}
                              </div>
                              <input
                                type="time"
                                value={slot.startTime}
                                onChange={(e) =>
                                  handleNewTimeSlotChange(
                                    sIdx,
                                    "startTime",
                                    e.target.value,
                                  )
                                }
                                style={{
                                  ...creamInput,
                                  padding: "7px 10px",
                                  fontSize: "0.78rem",
                                  flex: 1,
                                  minWidth: "90px",
                                }}
                                title={labels.startTime}
                              />
                              <span
                                style={{ fontSize: "0.8rem", opacity: 0.5 }}
                              >
                                -
                              </span>
                              <input
                                type="time"
                                value={slot.endTime}
                                onChange={(e) =>
                                  handleNewTimeSlotChange(
                                    sIdx,
                                    "endTime",
                                    e.target.value,
                                  )
                                }
                                style={{
                                  ...creamInput,
                                  padding: "7px 10px",
                                  fontSize: "0.78rem",
                                  flex: 1,
                                  minWidth: "90px",
                                }}
                                title={labels.endTime}
                              />
                              <div
                                style={{
                                  position: "relative",
                                  flex: 0.8,
                                  minWidth: "75px",
                                }}
                              >
                                <input
                                  type="number"
                                  value={slot.capacity}
                                  onChange={(e) =>
                                    handleNewTimeSlotChange(
                                      sIdx,
                                      "capacity",
                                      e.target.value,
                                    )
                                  }
                                  placeholder={labels.cap}
                                  style={{
                                    ...creamInput,
                                    padding: "7px 8px 7px 28px",
                                    fontSize: "0.78rem",
                                  }}
                                />
                                <Users
                                  size={13}
                                  style={{
                                    position: "absolute",
                                    left: "9px",
                                    top: "50%",
                                    transform: "translateY(-50%)",
                                    opacity: 0.4,
                                  }}
                                />
                              </div>
                              <button
                                onClick={() => removeNewTimeSlot(sIdx)}
                                style={{
                                  background: "none",
                                  border: "none",
                                  color: "#c0392b",
                                  cursor: "pointer",
                                  padding: "4px",
                                }}
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          ))}
                          <button
                            onClick={addNewTimeSlot}
                            style={{
                              background: "none",
                              border: "1px dashed #caaff3",
                              borderRadius: "8px",
                              padding: "6px 10px",
                              fontSize: "0.75rem",
                              fontWeight: "600",
                              color: "#9960a8",
                              cursor: "pointer",
                              width: "fit-content",
                              display: "flex",
                              alignItems: "center",
                              gap: "4px",
                            }}
                          >
                            <Plus size={14} /> {labels.addSlot}
                          </button>
                        </div>
                      </div>

                      {/* Add Button */}
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "flex-end",
                          marginTop: "4px",
                        }}
                      >
                        <button
                          onClick={() => addSpecialEvent(selectedCourse)}
                          style={{
                            ...btnStyle,
                            width: isMobile ? "100%" : "auto",
                            padding: "10px 24px",
                            marginTop: 0,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: "6px",
                          }}
                        >
                          <Plus size={16} /> {labels.addAddon}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            <button
              onClick={() => savePrice(selectedCourse, activeCourse.text.en)}
              disabled={savingPriceId === selectedCourse}
              style={{
                ...btnStyle,
                marginTop: "0.5rem",
                padding: "14px",
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                gap: "10px",
              }}
            >
              {savingPriceId === selectedCourse ? (
                <Loader2 size={18} className="spinner" />
              ) : (
                <Save size={18} />
              )}
              {savingPriceId === selectedCourse ? labels.saving : labels.save}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
