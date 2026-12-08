import React, { useState, useEffect, useRef } from "react";
import { ChevronDown, Check } from "lucide-react";

/**
 * Custom styled dropdown replacing native <select>.
 * Supports either:
 *  - options: [{ value, label, sublabel? }]
 *  - groups:  [{ label, labelColor?, options: [{ value, label, sublabel? }] }]
 */
export default function AtelierSelect({
  value,
  onChange,
  options = [],
  groups = null,
  placeholder = "Select...",
  disabled = false,
  style = {},
  menuMaxHeight = "300px",
  showCheck = true,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const allOptions = groups ? groups.flatMap((g) => g.options || []) : options;

  const selectedOption = allOptions.find(
    (opt) => String(opt.value) === String(value),
  );

  const handleSelect = (optValue) => {
    if (disabled) return;
    onChange(optValue);
    setIsOpen(false);
  };

  const renderOption = (opt) => {
    const isSelected = String(opt.value) === String(value);
    return (
      <div
        key={String(opt.value)}
        onClick={() => handleSelect(opt.value)}
        style={{
          padding: "10px 12px",
          borderRadius: "8px",
          cursor: "pointer",
          backgroundColor: isSelected
            ? "rgba(202, 175, 243, 0.25)"
            : "transparent",
          color: isSelected ? "#9960a8" : "#1c0700",
          fontWeight: isSelected ? "700" : "500",
          fontSize: "0.9rem",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
          transition: "background-color 0.15s ease",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
          <span
            style={{
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {opt.label}
          </span>
          {opt.sublabel && (
            <span
              style={{
                fontSize: "0.65rem",
                opacity: 0.5,
                fontFamily: "monospace",
              }}
            >
              {opt.sublabel}
            </span>
          )}
        </div>
        {showCheck && isSelected && (
          <Check size={14} strokeWidth={3} style={{ flexShrink: 0 }} />
        )}
      </div>
    );
  };

  return (
    <div
      ref={containerRef}
      style={{ position: "relative", width: "100%", ...style }}
    >
      <div
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        style={{
          width: "100%",
          padding: "12px 14px",
          borderRadius: "12px",
          border: isOpen
            ? "2px solid #caaff3"
            : "1px solid rgba(28, 7, 0, 0.12)",
          backgroundColor: "#fdf8e1",
          color: "#1c0700",
          fontFamily: "Satoshi, sans-serif",
          fontSize: "0.9rem",
          fontWeight: selectedOption ? "600" : "400",
          cursor: disabled ? "not-allowed" : "pointer",
          opacity: disabled ? 0.6 : 1,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "8px",
          boxSizing: "border-box",
          userSelect: "none",
          transition: "border-color 0.15s ease",
        }}
      >
        <span
          style={{
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            opacity: selectedOption ? 1 : 0.6,
          }}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          size={17}
          style={{
            transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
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
            zIndex: 1000,
            maxHeight: menuMaxHeight,
            overflowY: "auto",
            padding: "6px",
          }}
        >
          {groups
            ? groups.map((group, gIdx) => (
                <div
                  key={group.label || gIdx}
                  style={{ marginBottom: gIdx < groups.length - 1 ? "6px" : 0 }}
                >
                  {group.label && (
                    <div
                      style={{
                        fontSize: "0.65rem",
                        fontWeight: "900",
                        textTransform: "uppercase",
                        color: group.labelColor || "#4e5f28",
                        padding: "6px 10px 4px 10px",
                        opacity: 0.7,
                      }}
                    >
                      {group.label}
                    </div>
                  )}
                  {(group.options || []).map(renderOption)}
                </div>
              ))
            : options.map(renderOption)}
        </div>
      )}
    </div>
  );
}
