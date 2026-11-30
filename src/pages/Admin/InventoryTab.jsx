import React, { useState, useEffect, useRef } from "react";
import { db } from "../../firebase";
import {
  collection,
  doc,
  getDoc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp,
  increment,
  arrayUnion,
} from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import {
  ShoppingCart,
  Package,
  Coffee,
  Plus,
  Minus,
  Check,
  Trash2,
  Pencil,
  Mail,
  CalendarClock,
  ChevronDown,
  Loader2,
  Sparkles,
  RefreshCw,
  Send,
  Tag,
  X,
  Search,
  Settings,
  MoreHorizontal,
} from "lucide-react";
import {
  formCardStyle,
  labelStyle,
  inputStyle,
  sectionTitleStyle,
} from "./AdminStyles";

// --- Default Categories (Neutral, Calm Styling) ---
const DEFAULT_STUDIO_CATEGORIES = [
  { id: "clay", en: "Clay", de: "Ton" },
  { id: "glaze", en: "Glazes", de: "Glasuren" },
  { id: "tools", en: "Tools & Equipment", de: "Werkzeuge" },
  { id: "supplies", en: "Studio Supplies", de: "Verbrauchsmaterial" },
];

const DEFAULT_FRIDGE_CATEGORIES = [
  { id: "drinks", en: "Drinks", de: "Getränke" },
  { id: "snacks", en: "Snacks", de: "Snacks" },
  { id: "fresh", en: "Fresh & Other", de: "Frisches & Sonstiges" },
];

// --- Helper: Compute next scheduled timestamp ---
const computeNextDate = (frequency, customDays = 7) => {
  const next = new Date();
  if (frequency === "weekly") {
    next.setDate(next.getDate() + 7);
  } else if (frequency === "biweekly") {
    next.setDate(next.getDate() + 14);
  } else if (frequency === "monthly") {
    next.setMonth(next.getMonth() + 1);
  } else if (frequency === "quarterly") {
    next.setMonth(next.getMonth() + 3);
  } else {
    const days = Math.max(1, parseInt(customDays || 7, 10));
    next.setDate(next.getDate() + days);
  }
  return next;
};

// --- Custom Styled Dropdown (No native <select>) ---
function AtelierDropdown({ value, options, onChange, compact = false }) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selectedOption =
    options.find((opt) => opt.value === value) || options[0];

  return (
    <div
      ref={wrapperRef}
      style={{ position: "relative", width: "100%", userSelect: "none" }}
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        style={{
          width: "100%",
          padding: compact ? "0.45rem 0.75rem" : "0.7rem 0.95rem",
          borderRadius: "12px",
          border: open ? "1px solid #9960a8" : "1px solid rgba(28, 7, 0, 0.12)",
          backgroundColor: "rgba(255, 252, 227, 0.75)",
          color: "#1c0700",
          fontFamily: "Satoshi",
          fontSize: compact ? "0.78rem" : "0.88rem",
          fontWeight: "600",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
          cursor: "pointer",
          transition: "all 0.15s ease",
          textAlign: "left",
        }}
      >
        <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
          {selectedOption?.label}
        </span>
        <ChevronDown
          size={14}
          color="#1c0700"
          style={{
            opacity: 0.5,
            flexShrink: 0,
            transform: open ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 0.2s ease",
          }}
        />
      </button>

      {open && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 5px)",
            left: 0,
            right: 0,
            minWidth: "160px",
            backgroundColor: "#fdf8e1",
            border: "1px solid rgba(28, 7, 0, 0.14)",
            borderRadius: "14px",
            boxShadow: "0 12px 30px rgba(28, 7, 0, 0.12)",
            padding: "5px",
            zIndex: 130,
            display: "flex",
            flexDirection: "column",
            gap: "3px",
          }}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                style={{
                  width: "100%",
                  padding: "8px 11px",
                  borderRadius: "9px",
                  border: "none",
                  backgroundColor: isSelected
                    ? "rgba(202, 175, 243, 0.35)"
                    : "transparent",
                  color: "#1c0700",
                  fontFamily: "Satoshi",
                  fontSize: "0.84rem",
                  fontWeight: isSelected ? "700" : "500",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  cursor: "pointer",
                  textAlign: "left",
                }}
              >
                <span>{opt.label}</span>
                {isSelected && <Check size={14} color="#4e5f28" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// --- Subtle Neutral Clickable Category Pill on Each Item ---
function CategoryPillPicker({ categoryId, categories, lang, onSelect, hint }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const current = categories.find((c) => c.id === categoryId) || categories[0];

  return (
    <div ref={ref} style={{ position: "relative", display: "inline-flex" }}>
      <button
        type="button"
        title={hint}
        onClick={() => setOpen((o) => !o)}
        style={{
          fontSize: "0.7rem",
          fontWeight: "700",
          padding: "3px 9px",
          borderRadius: "100px",
          border: "1px solid rgba(28, 7, 0, 0.1)",
          backgroundColor: "rgba(28, 7, 0, 0.04)",
          color: "#1c0700",
          opacity: 0.8,
          fontFamily: "Satoshi",
          cursor: "pointer",
          display: "inline-flex",
          alignItems: "center",
          gap: "4px",
        }}
      >
        <Tag size={10} style={{ opacity: 0.55 }} />
        <span>{current ? current[lang] || current.en : categoryId}</span>
        <ChevronDown size={11} style={{ opacity: 0.5 }} />
      </button>

      {open && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 5px)",
            left: 0,
            minWidth: "165px",
            backgroundColor: "#fdf8e1",
            border: "1px solid rgba(28, 7, 0, 0.14)",
            borderRadius: "12px",
            boxShadow: "0 10px 25px rgba(28, 7, 0, 0.12)",
            padding: "5px",
            zIndex: 95,
            display: "flex",
            flexDirection: "column",
            gap: "3px",
          }}
        >
          {categories.map((cat) => {
            const active = cat.id === current?.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  onSelect(cat.id);
                  setOpen(false);
                }}
                style={{
                  padding: "7px 10px",
                  borderRadius: "8px",
                  border: "none",
                  backgroundColor: active
                    ? "rgba(202, 175, 243, 0.35)"
                    : "transparent",
                  color: "#1c0700",
                  fontFamily: "Satoshi",
                  fontSize: "0.8rem",
                  fontWeight: active ? "700" : "500",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "8px",
                  cursor: "pointer",
                  textAlign: "left",
                }}
              >
                <span>{cat[lang] || cat.en}</span>
                {active && <Check size={13} color="#4e5f28" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// --- Inline Editable Title ---
function EditableTitle({ value, onSave, editHint }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef(null);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const commit = () => {
    const trimmed = draft.trim();
    setEditing(false);
    if (trimmed && trimmed !== value) {
      onSave(trimmed);
    } else {
      setDraft(value);
    }
  };

  if (editing) {
    return (
      <input
        ref={inputRef}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") {
            setDraft(value);
            setEditing(false);
          }
        }}
        style={{
          ...inputStyle,
          padding: "4px 10px",
          fontSize: "0.92rem",
          fontWeight: "700",
          backgroundColor: "rgba(255, 252, 227, 0.95)",
          border: "1px solid #9960a8",
          width: "100%",
          maxWidth: "280px",
        }}
      />
    );
  }

  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      title={editHint}
      style={{
        background: "none",
        border: "none",
        padding: 0,
        margin: 0,
        borderRadius: "6px",
        cursor: "pointer",
        display: "inline-flex",
        alignItems: "baseline",
        gap: "6px",
        color: "#1c0700",
        fontFamily: "Satoshi",
        fontSize: "0.95rem",
        fontWeight: "700",
        lineHeight: 1.3,
        textAlign: "left",
        wordBreak: "break-word",
      }}
    >
      <span>{value}</span>
      <Pencil
        size={12}
        style={{ opacity: 0.35, flexShrink: 0, transform: "translateY(1px)" }}
      />
    </button>
  );
}

// --- Minimal Spin-Free Quantity Stepper ---
function QuantityStepper({ value, onChange, min = 0 }) {
  const [textVal, setTextVal] = useState(String(value ?? min));

  useEffect(() => {
    setTextVal(String(value ?? min));
  }, [value, min]);

  const commitText = () => {
    const parsed = parseInt(textVal, 10);
    const valid = Number.isNaN(parsed) ? min : Math.max(min, parsed);
    setTextVal(String(valid));
    if (valid !== value) onChange(valid);
  };

  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        backgroundColor: "rgba(28, 7, 0, 0.04)",
        border: "1px solid rgba(28, 7, 0, 0.1)",
        borderRadius: "100px",
        padding: "3px 6px",
        gap: "2px",
        height: "32px",
        boxSizing: "border-box",
      }}
    >
      <button
        type="button"
        onClick={() => onChange(Math.max(min, Number(value || 0) - 1))}
        style={{
          width: "22px",
          height: "22px",
          border: "none",
          background: "transparent",
          color: "#1c0700",
          opacity: 0.55,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
          padding: 0,
        }}
      >
        <Minus size={12} />
      </button>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        value={textVal}
        onChange={(e) => {
          const digits = e.target.value.replace(/[^0-9]/g, "");
          setTextVal(digits);
        }}
        onBlur={commitText}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commitText();
          }
        }}
        style={{
          width: "28px",
          border: "none",
          background: "transparent",
          textAlign: "center",
          fontFamily: "Satoshi",
          fontWeight: "800",
          fontSize: "0.86rem",
          color: "#1c0700",
          outline: "none",
          padding: 0,
        }}
      />
      <button
        type="button"
        onClick={() => onChange(Number(value || 0) + 1)}
        style={{
          width: "22px",
          height: "22px",
          border: "none",
          background: "transparent",
          color: "#1c0700",
          opacity: 0.55,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
          padding: 0,
        }}
      >
        <Plus size={12} />
      </button>
    </div>
  );
}

// --- Click-to-Edit Stock Readout (Clean text by default, editable on tap) ---
function InlineStockControl({ value, label, onChange }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value ?? 0));
  const wrapperRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    setDraft(String(value ?? 0));
  }, [value]);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const commit = (valStr = draft) => {
    const parsed = parseInt(valStr, 10);
    const valid = Number.isNaN(parsed) ? 0 : Math.max(0, parsed);
    setDraft(String(valid));
    setEditing(false);
    if (valid !== value) onChange(valid);
  };

  useEffect(() => {
    if (!editing) return;
    const handleOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        commit();
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [editing, draft, value]);

  const isOut = Number(value || 0) === 0;

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "6px",
          backgroundColor: "rgba(28, 7, 0, 0.04)",
          border: isOut
            ? "1px dashed rgba(28, 7, 0, 0.25)"
            : "1px solid rgba(28, 7, 0, 0.08)",
          borderRadius: "100px",
          padding: "0 12px",
          height: "34px",
          boxSizing: "border-box",
          cursor: "pointer",
          fontFamily: "Satoshi",
          color: "#1c0700",
          flexShrink: 0,
        }}
      >
        <span
          style={{
            fontSize: "0.74rem",
            fontWeight: "600",
            opacity: 0.55,
          }}
        >
          {label}:
        </span>
        <span
          style={{
            fontSize: "0.94rem",
            fontWeight: "900",
            opacity: isOut ? 0.45 : 1,
          }}
        >
          {value ?? 0}
        </span>
        <Pencil size={11} style={{ opacity: 0.35, marginLeft: "1px" }} />
      </button>
    );
  }

  const step = (delta) => {
    const current = parseInt(draft, 10);
    const next = Math.max(0, (Number.isNaN(current) ? 0 : current) + delta);
    setDraft(String(next));
  };

  return (
    <div
      ref={wrapperRef}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "4px",
        backgroundColor: "rgba(255, 252, 227, 0.95)",
        border: "1.5px solid #9960a8",
        borderRadius: "100px",
        padding: "0 4px 0 6px",
        height: "34px",
        boxSizing: "border-box",
        flexShrink: 0,
      }}
    >
      <button
        type="button"
        onClick={() => step(-1)}
        style={{
          width: "22px",
          height: "22px",
          border: "none",
          background: "none",
          color: "#1c0700",
          opacity: 0.55,
          cursor: "pointer",
          padding: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Minus size={12} />
      </button>

      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        value={draft}
        onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, ""))}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          }
          if (e.key === "Escape") {
            setDraft(String(value ?? 0));
            setEditing(false);
          }
        }}
        style={{
          width: "30px",
          border: "none",
          background: "transparent",
          textAlign: "center",
          fontFamily: "Satoshi",
          fontWeight: "900",
          fontSize: "0.94rem",
          color: "#1c0700",
          outline: "none",
          padding: 0,
        }}
      />

      <button
        type="button"
        onClick={() => step(1)}
        style={{
          width: "22px",
          height: "22px",
          border: "none",
          background: "none",
          color: "#1c0700",
          opacity: 0.55,
          cursor: "pointer",
          padding: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Plus size={12} />
      </button>

      <button
        type="button"
        onClick={() => commit()}
        style={{
          width: "24px",
          height: "24px",
          borderRadius: "50%",
          border: "none",
          backgroundColor: "#4e5f28",
          color: "#fffce3",
          cursor: "pointer",
          padding: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Check size={13} />
      </button>
    </div>
  );
}

// --- Monochrome Category Filter Tabs + Custom Category Creator ---
function CategoryFilterTabs({
  categories,
  activeFilter,
  onSelectFilter,
  items,
  lang,
  allLabel,
  addCatLabel,
  catPlaceholderEn,
  catPlaceholderDe,
  saveLabel,
  onCreateCategory,
}) {
  const [adding, setAdding] = useState(false);
  const [nameEn, setNameEn] = useState("");
  const [nameDe, setNameDe] = useState("");

  const handleAdd = (e) => {
    e.preventDefault();
    const cleanEn = nameEn.trim() || nameDe.trim();
    const cleanDe = nameDe.trim() || nameEn.trim();
    if (!cleanEn) return;
    onCreateCategory(cleanEn, cleanDe);
    setNameEn("");
    setNameDe("");
    setAdding(false);
  };

  return (
    <div style={{ marginBottom: "1rem" }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "6px",
          alignItems: "center",
        }}
      >
        <button
          type="button"
          onClick={() => onSelectFilter("all")}
          style={{
            padding: "6px 13px",
            borderRadius: "100px",
            border:
              activeFilter === "all"
                ? "1px solid transparent"
                : "1px solid rgba(28, 7, 0, 0.1)",
            backgroundColor:
              activeFilter === "all" ? "#caaff3" : "rgba(28, 7, 0, 0.04)",
            color: "#1c0700",
            fontFamily: "Satoshi",
            fontSize: "0.78rem",
            fontWeight: activeFilter === "all" ? "800" : "600",
            cursor: "pointer",
            whiteSpace: "nowrap",
          }}
        >
          {allLabel} ({items.length})
        </button>

        {categories.map((cat) => {
          const count = items.filter((i) => i.category === cat.id).length;
          const isSelected = activeFilter === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectFilter(cat.id)}
              style={{
                padding: "6px 12px",
                borderRadius: "100px",
                border: isSelected
                  ? "1px solid transparent"
                  : "1px solid rgba(28, 7, 0, 0.1)",
                backgroundColor: isSelected
                  ? "#caaff3"
                  : "rgba(28, 7, 0, 0.04)",
                color: "#1c0700",
                opacity: isSelected ? 1 : 0.78,
                fontFamily: "Satoshi",
                fontSize: "0.78rem",
                fontWeight: isSelected ? "800" : "600",
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              {cat[lang] || cat.en} ({count})
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          style={{
            padding: "6px 11px",
            borderRadius: "100px",
            border: "1px dashed rgba(28, 7, 0, 0.22)",
            backgroundColor: "transparent",
            color: "#1c0700",
            opacity: 0.65,
            fontFamily: "Satoshi",
            fontSize: "0.76rem",
            fontWeight: "700",
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            whiteSpace: "nowrap",
          }}
        >
          {adding ? <X size={12} /> : <Plus size={12} />}
          <span>{addCatLabel}</span>
        </button>
      </div>

      {adding && (
        <form
          onSubmit={handleAdd}
          style={{
            marginTop: "8px",
            padding: "10px 12px",
            borderRadius: "14px",
            backgroundColor: "rgba(28, 7, 0, 0.03)",
            border: "1px solid rgba(28, 7, 0, 0.1)",
            display: "flex",
            flexWrap: "wrap",
            gap: "8px",
            alignItems: "center",
          }}
        >
          <input
            type="text"
            placeholder={catPlaceholderEn}
            value={nameEn}
            onChange={(e) => setNameEn(e.target.value)}
            style={{
              ...inputStyle,
              flex: "1 1 130px",
              padding: "7px 10px",
              fontSize: "0.82rem",
            }}
          />
          <input
            type="text"
            placeholder={catPlaceholderDe}
            value={nameDe}
            onChange={(e) => setNameDe(e.target.value)}
            style={{
              ...inputStyle,
              flex: "1 1 130px",
              padding: "7px 10px",
              fontSize: "0.82rem",
            }}
          />
          <button
            type="submit"
            style={{
              padding: "8px 15px",
              borderRadius: "100px",
              border: "none",
              backgroundColor: "#4e5f28",
              color: "#fffce3",
              fontFamily: "Satoshi",
              fontSize: "0.78rem",
              fontWeight: "800",
              cursor: "pointer",
            }}
          >
            {saveLabel}
          </button>
        </form>
      )}
    </div>
  );
}

// --- Expandable Inline New Item Creator Inside Each Inventory Card ---
function InlineItemCreator({
  isOpen,
  onClose,
  section,
  categoryOptions,
  defaultCategory,
  frequencyOptions,
  placeholderText,
  labels,
  isMobile,
  onCreated,
}) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(defaultCategory);
  const [stock, setStock] = useState(1);
  const [mode, setMode] = useState("manual");
  const [freq, setFreq] = useState(section === "fridge" ? "weekly" : "monthly");
  const [customDays, setCustomDays] = useState(7);
  const [autoAmount, setAutoAmount] = useState(1);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setCategory(defaultCategory);
  }, [defaultCategory]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const nextAutoAddAt =
        mode === "schedule" ? computeNextDate(freq, customDays) : null;

      await addDoc(collection(db, "studio_inventory"), {
        title: title.trim(),
        section,
        category,
        stock: Math.max(0, Number(stock || 0)),
        restockMode: mode,
        scheduleFrequency: freq,
        customDays: Math.max(1, Number(customDays || 7)),
        autoAmount: Math.max(1, Number(autoAmount || 1)),
        nextAutoAddAt,
        createdAt: serverTimestamp(),
      });

      setTitle("");
      setStock(1);
      setMode("manual");
      setAutoAmount(1);
      onCreated?.();
      onClose();
    } catch (err) {
      console.error("Failed creating item:", err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      style={{
        padding: isMobile ? "1rem" : "1.2rem",
        borderRadius: "16px",
        backgroundColor: "#fefce6",
        border: "1px solid rgba(28, 7, 0, 0.12)",
        marginBottom: "1.2rem",
        display: "flex",
        flexDirection: "column",
        gap: "12px",
        animation: "fadeIn 0.2s ease",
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
            fontSize: "0.75rem",
            fontWeight: "900",
            textTransform: "uppercase",
            letterSpacing: "0.06em",
            color: "#1c0700",
            opacity: 0.65,
          }}
        >
          {labels.formTitle}
        </span>
        <button
          type="button"
          onClick={onClose}
          style={{
            background: "none",
            border: "none",
            color: "#1c0700",
            opacity: 0.5,
            cursor: "pointer",
            padding: "2px",
            display: "flex",
          }}
        >
          <X size={16} />
        </button>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: isMobile ? "1fr" : "1.4fr 1fr",
          gap: "10px",
        }}
      >
        <div>
          <label style={labelStyle}>{labels.itemNameLabel}</label>
          <input
            type="text"
            required
            autoFocus
            placeholder={placeholderText}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            style={{
              ...inputStyle,
              padding: "0.7rem 0.9rem",
              backgroundColor: "rgba(255, 252, 227, 0.8)",
            }}
          />
        </div>
        <div>
          <label style={labelStyle}>{labels.categoryLabel}</label>
          <AtelierDropdown
            value={category}
            options={categoryOptions}
            onChange={setCategory}
          />
        </div>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: isMobile ? "column" : "row",
          alignItems: isMobile ? "stretch" : "flex-end",
          justifyContent: "space-between",
          gap: "12px",
        }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "flex-end",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <div>
            <label style={labelStyle}>{labels.initialStockLabel}</label>
            <QuantityStepper min={0} value={stock} onChange={setStock} />
          </div>

          <div>
            <label style={labelStyle}>{labels.restockModeLabel}</label>
            <div
              style={{
                display: "inline-flex",
                backgroundColor: "rgba(28, 7, 0, 0.06)",
                padding: "3px",
                borderRadius: "100px",
              }}
            >
              <button
                type="button"
                onClick={() => setMode("manual")}
                style={{
                  padding: "6px 12px",
                  borderRadius: "100px",
                  border: "none",
                  cursor: "pointer",
                  fontFamily: "Satoshi",
                  fontWeight: "700",
                  fontSize: "0.78rem",
                  backgroundColor:
                    mode === "manual" ? "#caaff3" : "transparent",
                  color: "#1c0700",
                }}
              >
                {labels.modeManual}
              </button>
              <button
                type="button"
                onClick={() => setMode("schedule")}
                style={{
                  padding: "6px 12px",
                  borderRadius: "100px",
                  border: "none",
                  cursor: "pointer",
                  fontFamily: "Satoshi",
                  fontWeight: "700",
                  fontSize: "0.78rem",
                  backgroundColor:
                    mode === "schedule" ? "#caaff3" : "transparent",
                  color: "#1c0700",
                }}
              >
                {labels.modeSchedule}
              </button>
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          style={{
            width: isMobile ? "100%" : "auto",
            justifyContent: "center",
            padding: "0.72rem 1.35rem",
            borderRadius: "100px",
            border: "none",
            backgroundColor: "#4e5f28",
            color: "#fffce3",
            fontFamily: "Satoshi",
            fontWeight: "800",
            fontSize: "0.84rem",
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
          }}
        >
          {saving ? (
            <Loader2 className="spinner" size={15} />
          ) : (
            <>
              <Check size={15} />
              <span>{labels.saveItemBtn}</span>
            </>
          )}
        </button>
      </div>

      {mode === "schedule" && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "12px",
            alignItems: "flex-end",
            paddingTop: "10px",
            borderTop: "1px dashed rgba(28, 7, 0, 0.12)",
          }}
        >
          <div style={{ flex: "1 1 180px", maxWidth: "260px" }}>
            <label style={labelStyle}>{labels.scheduleFreqLabel}</label>
            <AtelierDropdown
              value={freq}
              options={frequencyOptions}
              onChange={setFreq}
            />
          </div>

          {freq === "custom" && (
            <div>
              <label style={labelStyle}>{labels.customDaysLabel}</label>
              <QuantityStepper
                min={1}
                value={customDays}
                onChange={setCustomDays}
              />
            </div>
          )}

          <div>
            <label style={labelStyle}>{labels.autoAmountLabel}</label>
            <QuantityStepper
              min={1}
              value={autoAmount}
              onChange={setAutoAmount}
            />
          </div>
        </div>
      )}
    </form>
  );
}

export default function InventoryTab({
  isMobile,
  currentLang,
  user,
  adminData,
}) {
  const lang = currentLang === "de" ? "de" : "en";

  const TEXT = {
    en: {
      shoppingTitle: "Shopping List (To Buy)",
      shoppingSubtitle:
        "Check off bought items to automatically add them to your stock.",
      emptyShopping: "Everything is stocked up! Nothing on the list right now.",
      quickAddPlaceholder: "Add quick item to shopping list...",
      addQuickBtn: "Add",
      boughtToast: "Checked off & stock updated!",
      createdToast: "Item added!",
      editTitleHint: "Click to edit item title",
      changeCategoryHint: "Click to change category",
      searchPlaceholder: "Search studio or fridge items...",
      sectionAll: "All Sections",
      sectionStudio: "Studio",
      sectionFridge: "Fridge",
      inventoryTitle: "Studio Inventory",
      fridgeTitle: "Fridge Inventory",
      addItemToggle: "Add Item",
      closeToggle: "Close",
      newStudioFormTitle: "New Studio Item",
      newFridgeFormTitle: "New Fridge Item",
      itemNameLabel: "Item Name",
      itemNamePlaceholder: "e.g., Stoneware Clay G&S 254 (10kg)",
      fridgeItemPlaceholder: "e.g., Sparkling Water (6x 1L)",
      categoryLabel: "Category",
      allCategories: "All",
      addCategoryBtn: "Category",
      catPlaceholderEn: "Category (EN)",
      catPlaceholderDe: "Kategorie (DE)",
      saveCategoryBtn: "Add",
      emptyCategoryFilter: "No matching items found.",
      initialStockLabel: "Amount",
      restockModeLabel: "Shopping Rule",
      modeManual: "Manual",
      modeSchedule: "Auto-Schedule",
      scheduleFreqLabel: "Interval",
      autoAmountLabel: "Auto Amount",
      customDaysLabel: "Every X Days",
      saveItemBtn: "Save Item",
      inStock: "Stock",
      inFridge: "Stock",
      onShoppingList: "On list",
      addToListBtn: "To List",
      autoBadge: "Auto",
      manualBadge: "Manual",
      fridgeTag: "Fridge",
      freqWeekly: "Every Week",
      freqBiweekly: "Every 2 Weeks",
      freqMonthly: "Every Month",
      freqQuarterly: "Every 3 Months",
      freqCustom: "Custom Interval (Days)",
      aboTitle: "Shopping Abo",
      aboModalSubtitle:
        "Want email reminders when items are on the shopping list? Choose your schedule and get the full list with a direct link back here.",
      aboEmailLabel: "Profile Email",
      aboFreqLabel: "Delivery Schedule",
      aboLangLabel: "Email Language",
      aboInactive: "Subscribe to Shopping Abo",
      aboPause: "Unsubscribe / Pause",
      aboSave: "Save Settings",
      aboSaved: "Shopping Abo updated!",
      aboTestBtn: "Send Test Email",
      aboTestSent: "Email sent to your profile address!",
      aboBarActive: "Active",
      aboBarOff: "Not subscribed",
      aboManageBtn: "Manage Abo",
      aboSetupBtn: "Set Up Abo",
      maybeLater: "Maybe Later",
      placeholderShoppingTitle: "Brush-On Transparent Glaze",
      placeholderInventoryTitle: "Stoneware Clay 10kg Pack",
      placeholderFridgeTitle: "Sparkling Water (6x 1L)",
      deleteConfirm: "Remove this item?",
    },
    de: {
      shoppingTitle: "Einkaufsliste (Zu besorgen)",
      shoppingSubtitle:
        "Hake gekaufte Artikel ab, um den Bestand automatisch zu erhöhen.",
      emptyShopping: "Alles auf Lager! Aktuell steht nichts auf der Liste.",
      quickAddPlaceholder: "Schnellen Artikel auf die Liste setzen...",
      addQuickBtn: "Hinzufügen",
      boughtToast: "Abgehakt & Bestand aktualisiert!",
      createdToast: "Artikel hinzugefügt!",
      editTitleHint: "Klicken, um den Titel zu bearbeiten",
      changeCategoryHint: "Klicken, um die Kategorie zu ändern",
      searchPlaceholder: "Atelier- oder Kühlschrank-Artikel suchen...",
      sectionAll: "Alle Bereiche",
      sectionStudio: "Atelier",
      sectionFridge: "Kühlschrank",
      inventoryTitle: "Atelier Inventar",
      fridgeTitle: "Kühlschrank Inventar",
      addItemToggle: "Neuer Artikel",
      closeToggle: "Schliessen",
      newStudioFormTitle: "Neuer Atelier-Artikel",
      newFridgeFormTitle: "Neuer Kühlschrank-Artikel",
      itemNameLabel: "Artikelname",
      itemNamePlaceholder: "z.B. Steinzeugton G&S 254 (10kg)",
      fridgeItemPlaceholder: "z.B. Sprudelwasser (6x 1L)",
      categoryLabel: "Kategorie",
      allCategories: "Alle",
      addCategoryBtn: "Kategorie",
      catPlaceholderEn: "Category (EN)",
      catPlaceholderDe: "Kategorie (DE)",
      saveCategoryBtn: "Speichern",
      emptyCategoryFilter: "Keine passenden Artikel gefunden.",
      initialStockLabel: "Anzahl",
      restockModeLabel: "Einkaufs-Regel",
      modeManual: "Manuell",
      modeSchedule: "Zeitplan",
      scheduleFreqLabel: "Intervall",
      autoAmountLabel: "Auto-Menge",
      customDaysLabel: "Alle X Tage",
      saveItemBtn: "Artikel speichern",
      inStock: "Bestand",
      inFridge: "Bestand",
      onShoppingList: "Auf Liste",
      addToListBtn: "Auf Liste",
      autoBadge: "Auto",
      manualBadge: "Manuell",
      fridgeTag: "Kühlschrank",
      freqWeekly: "Jede Woche",
      freqBiweekly: "Alle 2 Wochen",
      freqMonthly: "Jeden Monat",
      freqQuarterly: "Alle 3 Monate",
      freqCustom: "Eigenes Intervall (Tage)",
      aboTitle: "Shopping Abo",
      aboModalSubtitle:
        "Möchtest du per E-Mail erinnert werden, wenn Artikel auf der Einkaufsliste stehen? Wähle dein Intervall inklusive Direktlink zu diesem Tab.",
      aboEmailLabel: "Profil-E-Mail",
      aboFreqLabel: "Versand-Intervall",
      aboLangLabel: "E-Mail-Sprache",
      aboInactive: "Shopping Abo aktivieren",
      aboSave: "Einstellungen speichern",
      aboPause: "Abo pausieren / abmelden",
      aboSaved: "Shopping Abo aktualisiert!",
      aboTestBtn: "Test-Mail senden",
      aboTestSent: "E-Mail wurde an deine Profil-Adresse gesendet!",
      aboBarActive: "Aktiv",
      aboBarOff: "Nicht aktiviert",
      aboManageBtn: "Abo verwalten",
      aboSetupBtn: "Abo einrichten",
      maybeLater: "Später vielleicht",
      placeholderShoppingTitle: "Transparentglasur zum Pinseln",
      placeholderInventoryTitle: "Steinzeugton 10kg Paket",
      placeholderFridgeTitle: "Sprudelwasser (6x 1L)",
      deleteConfirm: "Diesen Artikel entfernen?",
    },
  }[lang];

  const FREQUENCY_OPTIONS = [
    { value: "weekly", label: TEXT.freqWeekly },
    { value: "biweekly", label: TEXT.freqBiweekly },
    { value: "monthly", label: TEXT.freqMonthly },
    { value: "quarterly", label: TEXT.freqQuarterly },
    { value: "custom", label: TEXT.freqCustom },
  ];

  const LANG_OPTIONS = [
    { value: "de", label: "Deutsch" },
    { value: "en", label: "English" },
  ];

  // --- Data State ---
  const [shoppingItems, setShoppingItems] = useState([]);
  const [inventoryItems, setInventoryItems] = useState([]);
  const [customStudioCats, setCustomStudioCats] = useState([]);
  const [customFridgeCats, setCustomFridgeCats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [checkingOffId, setCheckingOffId] = useState(null);
  const [statusToast, setStatusToast] = useState("");

  // --- Navigation, Search & Inline Creator Toggles ---
  const [searchQuery, setSearchQuery] = useState("");
  const [sectionView, setSectionView] = useState("all"); // "all" | "studio" | "fridge"
  const [studioFilter, setStudioFilter] = useState("all");
  const [fridgeFilter, setFridgeFilter] = useState("all");
  const [showAddStudio, setShowAddStudio] = useState(false);
  const [showAddFridge, setShowAddFridge] = useState(false);

  // --- Quick Add to Shopping List ---
  const [quickTitle, setQuickTitle] = useState("");
  const [quickAmount, setQuickAmount] = useState(1);

  // --- Per-Inventory-Row Chosen Amount, Open Picker & Options Drawer ---
  const [addAmounts, setAddAmounts] = useState({});
  const [addingToListId, setAddingToListId] = useState(null);
  const [expandedItemId, setExpandedItemId] = useState(null);

  // --- Shopping Abo & Modal State ---
  const profileEmail = adminData?.email || user?.email || "";
  const [aboActive, setAboActive] = useState(false);
  const [aboFreq, setAboFreq] = useState("weekly");
  const [aboCustomDays, setAboCustomDays] = useState(7);
  const [aboLang, setAboLang] = useState(lang);
  const [savingAbo, setSavingAbo] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [isAboModalOpen, setIsAboModalOpen] = useState(false);

  const studioCategories = [...DEFAULT_STUDIO_CATEGORIES, ...customStudioCats];
  const fridgeCategories = [
    ...DEFAULT_FRIDGE_CATEGORIES,
    ...customFridgeCats.filter((c) => c.id !== "milk"),
  ];

  const studioCategoryOptions = studioCategories.map((c) => ({
    value: c.id,
    label: c[lang] || c.en,
  }));
  const fridgeCategoryOptions = fridgeCategories.map((c) => ({
    value: c.id,
    label: c[lang] || c.en,
  }));

  const showToast = (msg) => {
    setStatusToast(msg);
    setTimeout(() => setStatusToast(""), 3000);
  };

  // 1. Seed initial placeholder items once (No milk references)
  useEffect(() => {
    const ensurePlaceholderSeed = async () => {
      try {
        const initRef = doc(db, "settings", "studio_inventory_init");
        const initSnap = await getDoc(initRef);
        const initData = initSnap.exists() ? initSnap.data() : {};

        if (!initSnap.exists()) {
          const invDoc = await addDoc(collection(db, "studio_inventory"), {
            title: TEXT.placeholderInventoryTitle,
            section: "studio",
            category: "clay",
            stock: 4,
            restockMode: "manual",
            scheduleFrequency: "monthly",
            customDays: 30,
            autoAmount: 2,
            createdAt: serverTimestamp(),
          });

          const fridgeDoc = await addDoc(collection(db, "studio_inventory"), {
            title: TEXT.placeholderFridgeTitle,
            section: "fridge",
            category: "drinks",
            stock: 2,
            restockMode: "manual",
            scheduleFrequency: "weekly",
            customDays: 7,
            autoAmount: 2,
            createdAt: serverTimestamp(),
          });

          await addDoc(collection(db, "studio_shopping_list"), {
            title: TEXT.placeholderShoppingTitle,
            amount: 2,
            section: "studio",
            category: "glaze",
            inventoryItemId: null,
            createdAt: serverTimestamp(),
          });

          await setDoc(initRef, {
            initializedAt: serverTimestamp(),
            sampleInventoryId: invDoc.id,
            fridgeSeeded: true,
            sampleFridgeId: fridgeDoc.id,
          });
        } else if (!initData.fridgeSeeded) {
          const fridgeDoc = await addDoc(collection(db, "studio_inventory"), {
            title: TEXT.placeholderFridgeTitle,
            section: "fridge",
            category: "drinks",
            stock: 2,
            restockMode: "manual",
            scheduleFrequency: "weekly",
            customDays: 7,
            autoAmount: 2,
            createdAt: serverTimestamp(),
          });
          await setDoc(
            initRef,
            { fridgeSeeded: true, sampleFridgeId: fridgeDoc.id },
            { merge: true },
          );
        } else if (initData.sampleFridgeId && !initData.milkSampleReplaced) {
          // Clean up previously seeded Oat Milk sample if untouched
          const sampleRef = doc(
            db,
            "studio_inventory",
            initData.sampleFridgeId,
          );
          const sampleSnap = await getDoc(sampleRef);
          if (
            sampleSnap.exists() &&
            (sampleSnap.data().category === "milk" ||
              (sampleSnap.data().title || "").toLowerCase().includes("milk") ||
              (sampleSnap.data().title || "").toLowerCase().includes("milch"))
          ) {
            await updateDoc(sampleRef, {
              title: TEXT.placeholderFridgeTitle,
              category: "drinks",
            });
          }
          await setDoc(initRef, { milkSampleReplaced: true }, { merge: true });
        }
      } catch (err) {
        console.error("Error checking inventory seed:", err);
      }
    };
    ensurePlaceholderSeed();
  }, []);

  // 2. Real-time listeners + First-time Shopping Abo popup check
  useEffect(() => {
    const unsubShop = onSnapshot(
      collection(db, "studio_shopping_list"),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort(
          (a, b) =>
            (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0),
        );
        setShoppingItems(list);
      },
    );

    const unsubInv = onSnapshot(collection(db, "studio_inventory"), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort(
        (a, b) =>
          (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0),
      );
      setInventoryItems(list);
      setLoading(false);
    });

    const unsubCats = onSnapshot(
      doc(db, "settings", "studio_inventory_categories"),
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          setCustomStudioCats(data.studio || []);
          setCustomFridgeCats(data.fridge || []);
        }
      },
    );

    let unsubAbo = () => {};
    if (user?.uid) {
      const promptKey = `atelier_abo_prompt_seen_${user.uid}`;
      unsubAbo = onSnapshot(
        doc(db, "inventory_subscriptions", user.uid),
        (docSnap) => {
          if (docSnap.exists()) {
            const data = docSnap.data();
            setAboActive(Boolean(data.active));
            if (data.frequency) setAboFreq(data.frequency);
            if (data.customDays) setAboCustomDays(data.customDays);
            if (data.lang) setAboLang(data.lang);
            localStorage.setItem(promptKey, "true");
          } else if (!localStorage.getItem(promptKey)) {
            setIsAboModalOpen(true);
            localStorage.setItem(promptKey, "true");
          }
        },
      );
    }

    return () => {
      unsubShop();
      unsubInv();
      unsubCats();
      unsubAbo();
    };
  }, [user?.uid]);

  // --- Custom Category Creation ---
  const handleCreateCustomCategory = async (
    targetSection,
    enLabel,
    deLabel,
  ) => {
    const slug = `${targetSection}_${Date.now().toString(36)}`;
    const newCat = {
      id: slug,
      en: enLabel,
      de: deLabel,
    };
    await setDoc(
      doc(db, "settings", "studio_inventory_categories"),
      {
        [targetSection]: arrayUnion(newCat),
      },
      { merge: true },
    );
  };

  // --- Shopping List Handlers ---
  const handleCheckOffBought = async (shopItem) => {
    setCheckingOffId(shopItem.id);
    try {
      if (shopItem.inventoryItemId) {
        const invExists = inventoryItems.some(
          (i) => i.id === shopItem.inventoryItemId,
        );
        if (invExists) {
          await updateDoc(
            doc(db, "studio_inventory", shopItem.inventoryItemId),
            {
              stock: increment(Number(shopItem.amount || 1)),
            },
          );
        }
      }
      await new Promise((r) => setTimeout(r, 240));
      await deleteDoc(doc(db, "studio_shopping_list", shopItem.id));
      showToast(TEXT.boughtToast);
    } catch (err) {
      console.error("Failed checking off item:", err);
    } finally {
      setCheckingOffId(null);
    }
  };

  const handleQuickAddShopping = async (e) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    try {
      await addDoc(collection(db, "studio_shopping_list"), {
        title: quickTitle.trim(),
        amount: Math.max(1, Number(quickAmount || 1)),
        section: "studio",
        category: "supplies",
        inventoryItemId: null,
        createdAt: serverTimestamp(),
      });
      setQuickTitle("");
      setQuickAmount(1);
    } catch (err) {
      console.error("Error adding shopping item:", err);
    }
  };

  const handleUpdateShoppingTitle = async (shopItem, updatedTitle) => {
    await updateDoc(doc(db, "studio_shopping_list", shopItem.id), {
      title: updatedTitle,
    });
    if (shopItem.inventoryItemId) {
      const invExists = inventoryItems.some(
        (i) => i.id === shopItem.inventoryItemId,
      );
      if (invExists) {
        await updateDoc(doc(db, "studio_inventory", shopItem.inventoryItemId), {
          title: updatedTitle,
        });
      }
    }
  };

  const handleUpdateShoppingAmount = async (id, nextAmount) => {
    if (nextAmount < 1) return;
    await updateDoc(doc(db, "studio_shopping_list", id), {
      amount: nextAmount,
    });
  };

  // --- Inventory Item Updates ---
  const handleAddFromInventoryToList = async (invItem) => {
    const chosenQty = Math.max(1, Number(addAmounts[invItem.id] ?? 1));
    const existingEntry = shoppingItems.find(
      (s) => s.inventoryItemId === invItem.id,
    );

    try {
      if (existingEntry) {
        await updateDoc(doc(db, "studio_shopping_list", existingEntry.id), {
          amount: Number(existingEntry.amount || 0) + chosenQty,
          title: invItem.title,
          section: invItem.section || "studio",
          category: invItem.category || "supplies",
        });
      } else {
        await addDoc(collection(db, "studio_shopping_list"), {
          title: invItem.title,
          amount: chosenQty,
          section: invItem.section || "studio",
          category: invItem.category || "supplies",
          inventoryItemId: invItem.id,
          createdAt: serverTimestamp(),
        });
      }
      setAddAmounts((prev) => ({ ...prev, [invItem.id]: 1 }));
      setAddingToListId(null);
    } catch (err) {
      console.error("Error adding item to shopping list:", err);
    }
  };

  const handleUpdateInventoryTitle = async (invItem, updatedTitle) => {
    await updateDoc(doc(db, "studio_inventory", invItem.id), {
      title: updatedTitle,
    });
    const linkedShop = shoppingItems.find(
      (s) => s.inventoryItemId === invItem.id,
    );
    if (linkedShop) {
      await updateDoc(doc(db, "studio_shopping_list", linkedShop.id), {
        title: updatedTitle,
      });
    }
  };

  const handleUpdateItemCategory = async (invItem, nextCatId) => {
    await updateDoc(doc(db, "studio_inventory", invItem.id), {
      category: nextCatId,
    });
    const linkedShop = shoppingItems.find(
      (s) => s.inventoryItemId === invItem.id,
    );
    if (linkedShop) {
      await updateDoc(doc(db, "studio_shopping_list", linkedShop.id), {
        category: nextCatId,
      });
    }
  };

  const handleToggleItemMode = async (invItem) => {
    const toggled = invItem.restockMode === "schedule" ? "manual" : "schedule";
    const freq = invItem.scheduleFrequency || "monthly";
    const cDays = invItem.customDays || 14;
    await updateDoc(doc(db, "studio_inventory", invItem.id), {
      restockMode: toggled,
      scheduleFrequency: freq,
      nextAutoAddAt:
        toggled === "schedule" ? computeNextDate(freq, cDays) : null,
    });
  };

  const handleUpdateItemFrequency = async (invItem, freq) => {
    await updateDoc(doc(db, "studio_inventory", invItem.id), {
      scheduleFrequency: freq,
      nextAutoAddAt: computeNextDate(freq, invItem.customDays || 7),
    });
  };

  // --- Shopping Abo Handlers ---
  const handleSaveAbo = async (nextActiveState = aboActive) => {
    if (!user?.uid || !profileEmail) return;
    setSavingAbo(true);
    try {
      await setDoc(
        doc(db, "inventory_subscriptions", user.uid),
        {
          userId: user.uid,
          email: profileEmail,
          firstName: adminData?.firstName || "Atelier Team",
          active: nextActiveState,
          frequency: aboFreq,
          customDays: Math.max(1, Number(aboCustomDays || 7)),
          lang: aboLang,
          baseUrl: window.location.origin,
          nextEmailAt: nextActiveState
            ? computeNextDate(aboFreq, aboCustomDays)
            : null,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      setAboActive(nextActiveState);
      setIsAboModalOpen(false);
      showToast(TEXT.aboSaved);
    } catch (err) {
      console.error("Failed saving Shopping Abo:", err);
    } finally {
      setSavingAbo(false);
    }
  };

  const handleSendTestAbo = async () => {
    setSendingTest(true);
    try {
      const functions = getFunctions();
      const triggerNow = httpsCallable(functions, "sendShoppingAboNow");
      await triggerNow({
        lang: aboLang,
        baseUrl: window.location.origin,
      });
      showToast(TEXT.aboTestSent);
    } catch (err) {
      alert("Error sending email: " + err.message);
    } finally {
      setSendingTest(false);
    }
  };

  // --- Filter & Search Items ---
  const normalizedSearch = searchQuery.trim().toLowerCase();

  const studioItems = inventoryItems.filter(
    (i) => (i.section || "studio") === "studio",
  );
  const fridgeItems = inventoryItems.filter((i) => i.section === "fridge");

  const visibleStudioItems = studioItems.filter((i) => {
    const itemCat = i.category || "supplies";
    const matchesCat = studioFilter === "all" || itemCat === studioFilter;
    const matchesQuery =
      !normalizedSearch ||
      (i.title || "").toLowerCase().includes(normalizedSearch);
    return matchesCat && matchesQuery;
  });

  const visibleFridgeItems = fridgeItems.filter((i) => {
    const itemCat =
      !i.category || i.category === "milk" ? "drinks" : i.category;
    const matchesCat = fridgeFilter === "all" || itemCat === fridgeFilter;
    const matchesQuery =
      !normalizedSearch ||
      (i.title || "").toLowerCase().includes(normalizedSearch);
    return matchesCat && matchesQuery;
  });

  const activeFreqLabel =
    FREQUENCY_OPTIONS.find((f) => f.value === aboFreq)?.label || aboFreq;

  // --- Clean Inventory Item Card (1 Row Desktop / 2 Rows Mobile + Collapsible Options) ---
  const renderInventoryCard = (inv, categoriesList, stockLabel) => {
    const linkedOnList = shoppingItems.find(
      (s) => s.inventoryItemId === inv.id,
    );
    const chosenAmount = addAmounts[inv.id] ?? 1;
    const isPickingQty = addingToListId === inv.id;
    const isExpanded = expandedItemId === inv.id;
    const isAuto = inv.restockMode === "schedule";
    const resolvedCategory =
      !inv.category || inv.category === "milk"
        ? inv.section === "fridge"
          ? "drinks"
          : "supplies"
        : inv.category;

    return (
      <div
        key={inv.id}
        style={{
          padding: isMobile ? "0.9rem 1rem" : "0.8rem 1.1rem",
          borderRadius: "16px",
          backgroundColor: "#fefce6",
          border: "1px solid rgba(28, 7, 0, 0.08)",
          display: "flex",
          flexDirection: "column",
          gap: "10px",
        }}
      >
        {/* Main Layout: Single Row on Desktop, Two Clean Rows on Mobile */}
        <div
          style={{
            display: "flex",
            flexDirection: isMobile ? "column" : "row",
            alignItems: isMobile ? "stretch" : "center",
            justifyContent: "space-between",
            gap: isMobile ? "10px" : "16px",
          }}
        >
          {/* Title + Inline Category Tag (+ Subtle Auto/On-List indicators) */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "8px",
              flex: 1,
              minWidth: 0,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                flexWrap: "wrap",
                minWidth: 0,
              }}
            >
              <EditableTitle
                value={inv.title}
                editHint={TEXT.editTitleHint}
                onSave={(val) => handleUpdateInventoryTitle(inv, val)}
              />

              <CategoryPillPicker
                categoryId={resolvedCategory}
                categories={categoriesList}
                lang={lang}
                hint={TEXT.changeCategoryHint}
                onSelect={(catId) => handleUpdateItemCategory(inv, catId)}
              />

              {isAuto && (
                <span
                  title={`${TEXT.autoBadge} (+${inv.autoAmount || 1})`}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "3px",
                    fontSize: "0.68rem",
                    fontWeight: "700",
                    opacity: 0.55,
                  }}
                >
                  <CalendarClock size={12} />
                  <span>+{inv.autoAmount || 1}</span>
                </span>
              )}

              {linkedOnList && (
                <span
                  style={{
                    fontSize: "0.68rem",
                    fontWeight: "800",
                    padding: "2px 8px",
                    borderRadius: "100px",
                    backgroundColor: "rgba(202, 175, 243, 0.3)",
                    color: "#1c0700",
                  }}
                >
                  {TEXT.onShoppingList}: {linkedOnList.amount}
                </span>
              )}
            </div>

            {isMobile && (
              <button
                type="button"
                onClick={() => setExpandedItemId(isExpanded ? null : inv.id)}
                style={{
                  background: isExpanded
                    ? "rgba(28, 7, 0, 0.08)"
                    : "transparent",
                  border: "none",
                  borderRadius: "8px",
                  color: "#1c0700",
                  opacity: isExpanded ? 0.9 : 0.45,
                  cursor: "pointer",
                  padding: "4px",
                  display: "flex",
                  flexShrink: 0,
                }}
              >
                <MoreHorizontal size={18} />
              </button>
            )}
          </div>

          {/* Action Row: Stock Control + "+ To List" (+ Desktop Options Button) */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "8px",
              flexShrink: 0,
            }}
          >
            <InlineStockControl
              value={inv.stock ?? 0}
              label={stockLabel}
              onChange={(val) =>
                updateDoc(doc(db, "studio_inventory", inv.id), {
                  stock: val,
                })
              }
            />

            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              {isPickingQty ? (
                <div
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    backgroundColor: "rgba(202, 175, 243, 0.18)",
                    padding: "2px 4px",
                    borderRadius: "100px",
                    border: "1px solid rgba(28, 7, 0, 0.1)",
                  }}
                >
                  <QuantityStepper
                    min={1}
                    value={chosenAmount}
                    onChange={(val) =>
                      setAddAmounts((prev) => ({ ...prev, [inv.id]: val }))
                    }
                  />
                  <button
                    type="button"
                    onClick={() => handleAddFromInventoryToList(inv)}
                    style={{
                      height: "30px",
                      padding: "0 11px",
                      borderRadius: "100px",
                      border: "none",
                      backgroundColor: "#caaff3",
                      color: "#1c0700",
                      fontFamily: "Satoshi",
                      fontWeight: "800",
                      fontSize: "0.75rem",
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                    }}
                  >
                    <Check size={13} />
                    <span>{TEXT.addQuickBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddingToListId(null)}
                    style={{
                      background: "none",
                      border: "none",
                      color: "#1c0700",
                      opacity: 0.45,
                      cursor: "pointer",
                      padding: "4px",
                      display: "flex",
                    }}
                  >
                    <X size={13} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setAddingToListId(inv.id)}
                  style={{
                    height: "34px",
                    padding: "0 14px",
                    borderRadius: "100px",
                    border: "1px solid rgba(28, 7, 0, 0.1)",
                    backgroundColor: "rgba(202, 175, 243, 0.28)",
                    color: "#1c0700",
                    fontFamily: "Satoshi",
                    fontWeight: "800",
                    fontSize: "0.78rem",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "5px",
                    whiteSpace: "nowrap",
                  }}
                >
                  <ShoppingCart size={13} />
                  <span>+ {TEXT.addToListBtn}</span>
                </button>
              )}

              {!isMobile && (
                <button
                  type="button"
                  onClick={() => setExpandedItemId(isExpanded ? null : inv.id)}
                  style={{
                    background: isExpanded
                      ? "rgba(28, 7, 0, 0.08)"
                      : "transparent",
                    border: "none",
                    borderRadius: "8px",
                    color: "#1c0700",
                    opacity: isExpanded ? 0.9 : 0.4,
                    cursor: "pointer",
                    padding: "6px",
                    display: "flex",
                  }}
                >
                  <MoreHorizontal size={17} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Collapsible Options Drawer (Restock Rule + Schedule + Delete) */}
        {isExpanded && (
          <div
            style={{
              paddingTop: "10px",
              borderTop: "1px dashed rgba(28, 7, 0, 0.1)",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "10px",
            }}
          >
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <button
                type="button"
                onClick={() => handleToggleItemMode(inv)}
                style={{
                  padding: "6px 12px",
                  borderRadius: "100px",
                  border: "1px solid rgba(28, 7, 0, 0.1)",
                  backgroundColor: isAuto
                    ? "rgba(202, 175, 243, 0.28)"
                    : "rgba(28, 7, 0, 0.04)",
                  color: "#1c0700",
                  fontFamily: "Satoshi",
                  fontSize: "0.74rem",
                  fontWeight: "700",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                }}
              >
                {isAuto ? <CalendarClock size={12} /> : <RefreshCw size={11} />}
                <span>
                  {isAuto
                    ? `${TEXT.autoBadge} (+${inv.autoAmount || 1})`
                    : TEXT.manualBadge}
                </span>
              </button>

              {isAuto && (
                <div style={{ minWidth: "155px" }}>
                  <AtelierDropdown
                    value={inv.scheduleFrequency || "monthly"}
                    options={FREQUENCY_OPTIONS}
                    onChange={(freq) => handleUpdateItemFrequency(inv, freq)}
                    compact
                  />
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                if (window.confirm(TEXT.deleteConfirm)) {
                  deleteDoc(doc(db, "studio_inventory", inv.id));
                }
              }}
              style={{
                background: "none",
                border: "none",
                color: "#c93b3b",
                opacity: 0.75,
                cursor: "pointer",
                padding: "4px 8px",
                fontFamily: "Satoshi",
                fontSize: "0.75rem",
                fontWeight: "700",
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
              }}
            >
              <Trash2 size={13} />
              <span>{lang === "de" ? "Entfernen" : "Delete"}</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  if (loading) {
    return (
      <div
        style={{
          padding: "3rem",
          display: "flex",
          justifyContent: "center",
        }}
      >
        <Loader2 className="spinner" size={32} color="#9960a8" />
      </div>
    );
  }

  return (
    <div
      style={{
        maxWidth: "980px",
        margin: "0 auto",
        display: "flex",
        flexDirection: "column",
        gap: "1.4rem",
      }}
    >
      {/* Floating feedback toast */}
      {statusToast && (
        <div
          style={{
            position: "fixed",
            bottom: "24px",
            right: "24px",
            backgroundColor: "#4e5f28",
            color: "#fffce3",
            padding: "11px 18px",
            borderRadius: "100px",
            fontWeight: "700",
            fontSize: "0.86rem",
            boxShadow: "0 10px 30px rgba(28, 7, 0, 0.2)",
            zIndex: 999,
            display: "flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <Sparkles size={15} />
          <span>{statusToast}</span>
        </div>
      )}

      {/* =================================================================== */}
      {/* 1. SHOPPING LIST (TO BUY)                                           */}
      {/* =================================================================== */}
      <div
        style={{
          ...formCardStyle,
          padding: isMobile ? "1.15rem" : "1.6rem",
          backgroundColor: "#fdf8e1",
          border: "1.5px solid rgba(202, 175, 243, 0.5)",
        }}
      >
        <div style={{ marginBottom: "1rem" }}>
          <div
            style={{
              ...sectionTitleStyle,
              marginBottom: "4px",
              fontSize: isMobile ? "0.82rem" : "0.9rem",
              letterSpacing: isMobile ? "0.06rem" : "0.1rem",
            }}
          >
            <ShoppingCart size={17} color="#9960a8" style={{ flexShrink: 0 }} />
            <span>{TEXT.shoppingTitle}</span>
            <span
              style={{
                backgroundColor: "#caaff3",
                color: "#1c0700",
                borderRadius: "100px",
                padding: "2px 9px",
                fontSize: "0.74rem",
                fontWeight: "800",
              }}
            >
              {shoppingItems.length}
            </span>
          </div>
          <p style={{ margin: 0, fontSize: "0.8rem", opacity: 0.6 }}>
            {TEXT.shoppingSubtitle}
          </p>
        </div>

        {shoppingItems.length === 0 ? (
          <div
            style={{
              padding: "1.1rem",
              borderRadius: "14px",
              backgroundColor: "rgba(28, 7, 0, 0.03)",
              border: "1px dashed rgba(28, 7, 0, 0.15)",
              textAlign: "center",
              fontSize: "0.85rem",
              fontWeight: "600",
              opacity: 0.7,
              marginBottom: "1rem",
            }}
          >
            {TEXT.emptyShopping}
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "8px",
              marginBottom: "1.1rem",
            }}
          >
            {shoppingItems.map((item) => {
              const isChecking = checkingOffId === item.id;
              const isFridgeItem = item.section === "fridge";
              const catPool = isFridgeItem
                ? fridgeCategories
                : studioCategories;
              const catObj = catPool.find((c) => c.id === item.category);

              return (
                <div
                  key={item.id}
                  style={{
                    display: "flex",
                    flexDirection: isMobile ? "column" : "row",
                    alignItems: isMobile ? "stretch" : "center",
                    justifyContent: "space-between",
                    gap: isMobile ? "10px" : "12px",
                    padding: isMobile ? "10px 12px" : "10px 14px",
                    borderRadius: "14px",
                    backgroundColor: "#fefce6",
                    border: "1px solid rgba(28, 7, 0, 0.08)",
                    opacity: isChecking ? 0.5 : 1,
                    transition: "all 0.2s ease",
                  }}
                >
                  {/* Top/Left: Check circle aligned cleanly with title */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: "10px",
                      flex: 1,
                      minWidth: 0,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => handleCheckOffBought(item)}
                      style={{
                        width: "24px",
                        height: "24px",
                        marginTop: "1px",
                        borderRadius: "50%",
                        border: isChecking
                          ? "2px solid #4e5f28"
                          : "2px solid #9960a8",
                        backgroundColor: isChecking ? "#4e5f28" : "transparent",
                        color: "#fffce3",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        cursor: "pointer",
                        flexShrink: 0,
                      }}
                    >
                      {isChecking && <Check size={14} />}
                    </button>

                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "4px",
                        flex: 1,
                        minWidth: 0,
                      }}
                    >
                      <EditableTitle
                        value={item.title}
                        editHint={TEXT.editTitleHint}
                        onSave={(val) => handleUpdateShoppingTitle(item, val)}
                      />

                      {(isFridgeItem || catObj) && (
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "5px",
                            flexWrap: "wrap",
                          }}
                        >
                          {isFridgeItem && (
                            <span
                              style={{
                                fontSize: "0.66rem",
                                fontWeight: "700",
                                padding: "2px 8px",
                                borderRadius: "100px",
                                backgroundColor: "rgba(28, 7, 0, 0.05)",
                                color: "#1c0700",
                                opacity: 0.75,
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "4px",
                              }}
                            >
                              <Coffee size={10} />
                              {TEXT.fridgeTag}
                            </span>
                          )}

                          {catObj && (
                            <span
                              style={{
                                fontSize: "0.66rem",
                                fontWeight: "700",
                                padding: "2px 8px",
                                borderRadius: "100px",
                                backgroundColor: "rgba(28, 7, 0, 0.05)",
                                color: "#1c0700",
                                opacity: 0.75,
                              }}
                            >
                              {catObj[lang] || catObj.en}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bottom/Right: Stepper + Delete aligned cleanly */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: isMobile ? "space-between" : "flex-end",
                      paddingLeft: isMobile ? "34px" : 0,
                      gap: "10px",
                    }}
                  >
                    <QuantityStepper
                      min={1}
                      value={item.amount || 1}
                      onChange={(val) =>
                        handleUpdateShoppingAmount(item.id, val)
                      }
                    />
                    <button
                      type="button"
                      onClick={() =>
                        deleteDoc(doc(db, "studio_shopping_list", item.id))
                      }
                      style={{
                        background: "none",
                        border: "none",
                        color: "#1c0700",
                        opacity: 0.35,
                        padding: "4px",
                        cursor: "pointer",
                        display: "flex",
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Quick one-off add to shopping list */}
        <form
          onSubmit={handleQuickAddShopping}
          style={{
            display: "flex",
            flexDirection: isMobile ? "column" : "row",
            gap: "8px",
            alignItems: isMobile ? "stretch" : "center",
            paddingTop: "10px",
            borderTop: "1px dashed rgba(28, 7, 0, 0.1)",
          }}
        >
          <input
            type="text"
            placeholder={TEXT.quickAddPlaceholder}
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            style={{
              ...inputStyle,
              flex: 1,
              padding: "0.65rem 0.95rem",
              fontSize: "0.88rem",
            }}
          />
          <div
            style={{
              display: "flex",
              gap: "8px",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <QuantityStepper
              min={1}
              value={quickAmount}
              onChange={setQuickAmount}
            />
            <button
              type="submit"
              style={{
                flex: isMobile ? 1 : "unset",
                justifyContent: "center",
                padding: "0.6rem 1.25rem",
                borderRadius: "100px",
                border: "none",
                backgroundColor: "#caaff3",
                color: "#1c0700",
                fontFamily: "Satoshi",
                fontWeight: "800",
                fontSize: "0.82rem",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "5px",
                whiteSpace: "nowrap",
              }}
            >
              <Plus size={15} />
              {TEXT.addQuickBtn}
            </button>
          </div>
        </form>
      </div>

      {/* =================================================================== */}
      {/* 2. QUICK SEARCH & SECTION FILTER BAR                                */}
      {/* =================================================================== */}
      <div
        style={{
          display: "flex",
          flexDirection: isMobile ? "column" : "row",
          gap: "10px",
          alignItems: "stretch",
          justifyContent: "space-between",
        }}
      >
        <div style={{ position: "relative", flex: 1 }}>
          <Search
            size={16}
            style={{
              position: "absolute",
              left: "14px",
              top: "50%",
              transform: "translateY(-50%)",
              opacity: 0.4,
              pointerEvents: "none",
            }}
          />
          <input
            type="text"
            placeholder={TEXT.searchPlaceholder}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              ...inputStyle,
              padding: "0.7rem 2.2rem 0.7rem 2.4rem",
              borderRadius: "100px",
              backgroundColor: "#fdf8e1",
              fontSize: "0.88rem",
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              style={{
                position: "absolute",
                right: "12px",
                top: "50%",
                transform: "translateY(-50%)",
                background: "none",
                border: "none",
                cursor: "pointer",
                opacity: 0.5,
                display: "flex",
              }}
            >
              <X size={15} />
            </button>
          )}
        </div>

        {/* Section Jump / Filter Pills */}
        <div
          style={{
            display: "flex",
            width: isMobile ? "100%" : "auto",
            boxSizing: "border-box",
            backgroundColor: "rgba(28, 7, 0, 0.05)",
            padding: "4px",
            borderRadius: "100px",
          }}
        >
          {[
            { id: "all", label: TEXT.sectionAll },
            {
              id: "studio",
              label: `${TEXT.sectionStudio} (${studioItems.length})`,
            },
            {
              id: "fridge",
              label: `${TEXT.sectionFridge} (${fridgeItems.length})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSectionView(tab.id)}
              style={{
                flex: isMobile ? 1 : "unset",
                padding: isMobile ? "7px 8px" : "6px 14px",
                borderRadius: "100px",
                border: "none",
                cursor: "pointer",
                fontFamily: "Satoshi",
                fontSize: isMobile ? "0.74rem" : "0.78rem",
                fontWeight: sectionView === tab.id ? "800" : "600",
                backgroundColor:
                  sectionView === tab.id ? "#caaff3" : "transparent",
                color: "#1c0700",
                whiteSpace: "nowrap",
                textAlign: "center",
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* =================================================================== */}
      {/* 3. STUDIO INVENTORY                                                 */}
      {/* =================================================================== */}
      {(sectionView === "all" || sectionView === "studio") && (
        <div
          style={{
            ...formCardStyle,
            padding: isMobile ? "1.15rem" : "1.6rem",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "8px",
              marginBottom: "1rem",
            }}
          >
            <div
              style={{
                ...sectionTitleStyle,
                marginBottom: 0,
                fontSize: isMobile ? "0.8rem" : "0.9rem",
                letterSpacing: isMobile ? "0.05rem" : "0.1rem",
              }}
            >
              <Package
                size={17}
                color="#1c0700"
                style={{ opacity: 0.7, flexShrink: 0 }}
              />
              <span>{TEXT.inventoryTitle}</span>
              <span
                style={{
                  backgroundColor: "rgba(28, 7, 0, 0.07)",
                  color: "#1c0700",
                  borderRadius: "100px",
                  padding: "2px 9px",
                  fontSize: "0.73rem",
                }}
              >
                {studioItems.length}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowAddStudio((v) => !v)}
              style={{
                padding: "7px 13px",
                borderRadius: "100px",
                border: "none",
                backgroundColor: showAddStudio
                  ? "rgba(28, 7, 0, 0.08)"
                  : "#4e5f28",
                color: showAddStudio ? "#1c0700" : "#fffce3",
                fontFamily: "Satoshi",
                fontWeight: "800",
                fontSize: "0.78rem",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "5px",
                flexShrink: 0,
              }}
            >
              {showAddStudio ? <X size={14} /> : <Plus size={14} />}
              <span>
                {showAddStudio ? TEXT.closeToggle : TEXT.addItemToggle}
              </span>
            </button>
          </div>

          <InlineItemCreator
            isOpen={showAddStudio}
            onClose={() => setShowAddStudio(false)}
            section="studio"
            categoryOptions={studioCategoryOptions}
            defaultCategory={studioFilter !== "all" ? studioFilter : "clay"}
            frequencyOptions={FREQUENCY_OPTIONS}
            placeholderText={TEXT.itemNamePlaceholder}
            isMobile={isMobile}
            onCreated={() => showToast(TEXT.createdToast)}
            labels={{
              formTitle: TEXT.newStudioFormTitle,
              itemNameLabel: TEXT.itemNameLabel,
              categoryLabel: TEXT.categoryLabel,
              initialStockLabel: TEXT.initialStockLabel,
              restockModeLabel: TEXT.restockModeLabel,
              modeManual: TEXT.modeManual,
              modeSchedule: TEXT.modeSchedule,
              scheduleFreqLabel: TEXT.scheduleFreqLabel,
              customDaysLabel: TEXT.customDaysLabel,
              autoAmountLabel: TEXT.autoAmountLabel,
              saveItemBtn: TEXT.saveItemBtn,
            }}
          />

          <CategoryFilterTabs
            categories={studioCategories}
            activeFilter={studioFilter}
            onSelectFilter={setStudioFilter}
            items={studioItems}
            lang={lang}
            allLabel={TEXT.allCategories}
            addCatLabel={TEXT.addCategoryBtn}
            catPlaceholderEn={TEXT.catPlaceholderEn}
            catPlaceholderDe={TEXT.catPlaceholderDe}
            saveLabel={TEXT.saveCategoryBtn}
            onCreateCategory={(en, de) =>
              handleCreateCustomCategory("studio", en, de)
            }
          />

          {visibleStudioItems.length === 0 ? (
            <div
              style={{
                padding: "1.3rem",
                borderRadius: "14px",
                backgroundColor: "rgba(28, 7, 0, 0.03)",
                textAlign: "center",
                fontSize: "0.84rem",
                opacity: 0.65,
              }}
            >
              {TEXT.emptyCategoryFilter}
            </div>
          ) : (
            <div
              style={{ display: "flex", flexDirection: "column", gap: "10px" }}
            >
              {visibleStudioItems.map((inv) =>
                renderInventoryCard(inv, studioCategories, TEXT.inStock),
              )}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* 4. FRIDGE INVENTORY (DIRECTLY BELOW STUDIO INVENTORY)               */}
      {/* =================================================================== */}
      {(sectionView === "all" || sectionView === "fridge") && (
        <div
          style={{
            ...formCardStyle,
            padding: isMobile ? "1.15rem" : "1.6rem",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "8px",
              marginBottom: "1rem",
            }}
          >
            <div
              style={{
                ...sectionTitleStyle,
                marginBottom: 0,
                fontSize: isMobile ? "0.8rem" : "0.9rem",
                letterSpacing: isMobile ? "0.05rem" : "0.1rem",
              }}
            >
              <Coffee
                size={17}
                color="#1c0700"
                style={{ opacity: 0.7, flexShrink: 0 }}
              />
              <span>{TEXT.fridgeTitle}</span>
              <span
                style={{
                  backgroundColor: "rgba(28, 7, 0, 0.07)",
                  color: "#1c0700",
                  borderRadius: "100px",
                  padding: "2px 9px",
                  fontSize: "0.73rem",
                }}
              >
                {fridgeItems.length}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowAddFridge((v) => !v)}
              style={{
                padding: "7px 13px",
                borderRadius: "100px",
                border: "none",
                backgroundColor: showAddFridge
                  ? "rgba(28, 7, 0, 0.08)"
                  : "#4e5f28",
                color: showAddFridge ? "#1c0700" : "#fffce3",
                fontFamily: "Satoshi",
                fontWeight: "800",
                fontSize: "0.78rem",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "5px",
                flexShrink: 0,
              }}
            >
              {showAddFridge ? <X size={14} /> : <Plus size={14} />}
              <span>
                {showAddFridge ? TEXT.closeToggle : TEXT.addItemToggle}
              </span>
            </button>
          </div>

          <InlineItemCreator
            isOpen={showAddFridge}
            onClose={() => setShowAddFridge(false)}
            section="fridge"
            categoryOptions={fridgeCategoryOptions}
            defaultCategory={fridgeFilter !== "all" ? fridgeFilter : "drinks"}
            frequencyOptions={FREQUENCY_OPTIONS}
            placeholderText={TEXT.fridgeItemPlaceholder}
            isMobile={isMobile}
            onCreated={() => showToast(TEXT.createdToast)}
            labels={{
              formTitle: TEXT.newFridgeFormTitle,
              itemNameLabel: TEXT.itemNameLabel,
              categoryLabel: TEXT.categoryLabel,
              initialStockLabel: TEXT.initialStockLabel,
              restockModeLabel: TEXT.restockModeLabel,
              modeManual: TEXT.modeManual,
              modeSchedule: TEXT.modeSchedule,
              scheduleFreqLabel: TEXT.scheduleFreqLabel,
              customDaysLabel: TEXT.customDaysLabel,
              autoAmountLabel: TEXT.autoAmountLabel,
              saveItemBtn: TEXT.saveItemBtn,
            }}
          />

          <CategoryFilterTabs
            categories={fridgeCategories}
            activeFilter={fridgeFilter}
            onSelectFilter={setFridgeFilter}
            items={fridgeItems}
            lang={lang}
            allLabel={TEXT.allCategories}
            addCatLabel={TEXT.addCategoryBtn}
            catPlaceholderEn={TEXT.catPlaceholderEn}
            catPlaceholderDe={TEXT.catPlaceholderDe}
            saveLabel={TEXT.saveCategoryBtn}
            onCreateCategory={(en, de) =>
              handleCreateCustomCategory("fridge", en, de)
            }
          />

          {visibleFridgeItems.length === 0 ? (
            <div
              style={{
                padding: "1.3rem",
                borderRadius: "14px",
                backgroundColor: "rgba(28, 7, 0, 0.03)",
                textAlign: "center",
                fontSize: "0.84rem",
                opacity: 0.65,
              }}
            >
              {TEXT.emptyCategoryFilter}
            </div>
          ) : (
            <div
              style={{ display: "flex", flexDirection: "column", gap: "10px" }}
            >
              {visibleFridgeItems.map((inv) =>
                renderInventoryCard(inv, fridgeCategories, TEXT.inFridge),
              )}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* 5. COMPACT SHOPPING ABO BAR AT THE VERY BOTTOM                      */}
      {/* =================================================================== */}
      <div
        style={{
          padding: "1rem 1.2rem",
          borderRadius: "20px",
          backgroundColor: "#fdf8e1",
          border: "1px solid rgba(28, 7, 0, 0.08)",
          display: "flex",
          flexDirection: isMobile ? "column" : "row",
          alignItems: isMobile ? "stretch" : "center",
          justifyContent: "space-between",
          gap: "12px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
          }}
        >
          <div
            style={{
              width: "34px",
              height: "34px",
              borderRadius: "50%",
              backgroundColor: "rgba(202, 175, 243, 0.25)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#1c0700",
              flexShrink: 0,
            }}
          >
            <Mail size={16} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                flexWrap: "wrap",
              }}
            >
              <span style={{ fontWeight: "800", fontSize: "0.9rem" }}>
                {TEXT.aboTitle}
              </span>
              <span
                style={{
                  fontSize: "0.68rem",
                  fontWeight: "800",
                  padding: "2px 9px",
                  borderRadius: "100px",
                  backgroundColor: aboActive
                    ? "rgba(202, 175, 243, 0.35)"
                    : "rgba(28, 7, 0, 0.06)",
                  color: "#1c0700",
                }}
              >
                {aboActive
                  ? `${TEXT.aboBarActive} (${activeFreqLabel})`
                  : TEXT.aboBarOff}
              </span>
            </div>
            <p
              style={{
                margin: 0,
                fontSize: "0.75rem",
                opacity: 0.55,
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {profileEmail}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsAboModalOpen(true)}
          style={{
            width: isMobile ? "100%" : "auto",
            justifyContent: "center",
            padding: "8px 16px",
            borderRadius: "100px",
            border: "none",
            backgroundColor: "#caaff3",
            color: "#1c0700",
            fontFamily: "Satoshi",
            fontWeight: "800",
            fontSize: "0.8rem",
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
          }}
        >
          <Settings size={14} />
          <span>{aboActive ? TEXT.aboManageBtn : TEXT.aboSetupBtn}</span>
        </button>
      </div>

      {/* =================================================================== */}
      {/* SHOPPING ABO POPUP MODAL                                            */}
      {/* =================================================================== */}
      {isAboModalOpen && (
        <div
          onClick={() => setIsAboModalOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(28, 7, 0, 0.55)",
            backdropFilter: "blur(4px)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "1rem",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "440px",
              backgroundColor: "#fdf8e1",
              borderRadius: "24px",
              padding: isMobile ? "1.4rem" : "1.8rem",
              border: "1px solid rgba(28, 7, 0, 0.12)",
              boxShadow: "0 20px 50px rgba(28, 7, 0, 0.25)",
              position: "relative",
            }}
          >
            <button
              type="button"
              onClick={() => setIsAboModalOpen(false)}
              style={{
                position: "absolute",
                top: "16px",
                right: "16px",
                background: "rgba(28, 7, 0, 0.06)",
                border: "none",
                borderRadius: "50%",
                width: "30px",
                height: "30px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                color: "#1c0700",
              }}
            >
              <X size={16} />
            </button>

            <div style={{ ...sectionTitleStyle, marginBottom: "8px" }}>
              <Mail size={18} color="#9960a8" />
              <span>{TEXT.aboTitle}</span>
            </div>

            <p
              style={{
                fontSize: "0.85rem",
                lineHeight: 1.55,
                opacity: 0.78,
                marginTop: 0,
                marginBottom: "1.2rem",
              }}
            >
              {TEXT.aboModalSubtitle}
            </p>

            <div style={{ marginBottom: "1rem" }}>
              <label style={labelStyle}>{TEXT.aboEmailLabel}</label>
              <div
                style={{
                  padding: "0.7rem 0.95rem",
                  borderRadius: "12px",
                  backgroundColor: "rgba(28, 7, 0, 0.04)",
                  fontSize: "0.86rem",
                  fontWeight: "700",
                  color: "#1c0700",
                }}
              >
                {profileEmail}
              </div>
            </div>

            <div style={{ marginBottom: "1rem" }}>
              <label style={labelStyle}>{TEXT.aboFreqLabel}</label>
              <AtelierDropdown
                value={aboFreq}
                options={FREQUENCY_OPTIONS}
                onChange={setAboFreq}
              />
            </div>

            {aboFreq === "custom" && (
              <div style={{ marginBottom: "1rem" }}>
                <label style={labelStyle}>{TEXT.customDaysLabel}</label>
                <QuantityStepper
                  min={1}
                  value={aboCustomDays}
                  onChange={setAboCustomDays}
                />
              </div>
            )}

            <div style={{ marginBottom: "1.3rem" }}>
              <label style={labelStyle}>{TEXT.aboLangLabel}</label>
              <AtelierDropdown
                value={aboLang}
                options={LANG_OPTIONS}
                onChange={setAboLang}
              />
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "8px",
              }}
            >
              {!aboActive ? (
                <>
                  <button
                    type="button"
                    disabled={savingAbo}
                    onClick={() => handleSaveAbo(true)}
                    style={{
                      width: "100%",
                      padding: "0.88rem",
                      borderRadius: "100px",
                      border: "none",
                      backgroundColor: "#caaff3",
                      color: "#1c0700",
                      fontFamily: "Satoshi",
                      fontWeight: "800",
                      fontSize: "0.88rem",
                      cursor: "pointer",
                    }}
                  >
                    {TEXT.aboInactive}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAboModalOpen(false)}
                    style={{
                      width: "100%",
                      padding: "0.65rem",
                      borderRadius: "100px",
                      border: "none",
                      backgroundColor: "transparent",
                      color: "#1c0700",
                      opacity: 0.6,
                      fontFamily: "Satoshi",
                      fontWeight: "700",
                      fontSize: "0.8rem",
                      cursor: "pointer",
                    }}
                  >
                    {TEXT.maybeLater}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={savingAbo}
                    onClick={() => handleSaveAbo(true)}
                    style={{
                      width: "100%",
                      padding: "0.85rem",
                      borderRadius: "100px",
                      border: "none",
                      backgroundColor: "#4e5f28",
                      color: "#fffce3",
                      fontFamily: "Satoshi",
                      fontWeight: "800",
                      fontSize: "0.88rem",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "6px",
                    }}
                  >
                    <Check size={16} />
                    <span>{TEXT.aboSave}</span>
                  </button>

                  <button
                    type="button"
                    disabled={sendingTest}
                    onClick={handleSendTestAbo}
                    style={{
                      width: "100%",
                      padding: "0.72rem",
                      borderRadius: "100px",
                      border: "1px solid rgba(28, 7, 0, 0.12)",
                      backgroundColor: "rgba(28, 7, 0, 0.04)",
                      color: "#1c0700",
                      fontFamily: "Satoshi",
                      fontWeight: "700",
                      fontSize: "0.8rem",
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "6px",
                    }}
                  >
                    {sendingTest ? (
                      <Loader2 className="spinner" size={14} />
                    ) : (
                      <Send size={14} />
                    )}
                    <span>{TEXT.aboTestBtn}</span>
                  </button>

                  <button
                    type="button"
                    disabled={savingAbo}
                    onClick={() => handleSaveAbo(false)}
                    style={{
                      width: "100%",
                      padding: "0.68rem",
                      borderRadius: "100px",
                      border: "1px solid rgba(28, 7, 0, 0.12)",
                      backgroundColor: "transparent",
                      color: "#1c0700",
                      opacity: 0.65,
                      fontFamily: "Satoshi",
                      fontWeight: "700",
                      fontSize: "0.78rem",
                      cursor: "pointer",
                    }}
                  >
                    {TEXT.aboPause}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
