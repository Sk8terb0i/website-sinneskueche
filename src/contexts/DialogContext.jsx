import React, { createContext, useContext, useState, useCallback } from "react";
import { X } from "lucide-react";

const DialogContext = createContext(null);

export function DialogProvider({ children }) {
  const [dialog, setDialog] = useState(null);

  const showAlert = useCallback((message, options = {}) => {
    return new Promise((resolve) => {
      setDialog({
        type: "alert",
        title: options.title || "",
        message,
        confirmText: options.confirmText || "OK",
        isDanger: !!options.isDanger,
        resolve,
      });
    });
  }, []);

  const showConfirm = useCallback((message, options = {}) => {
    return new Promise((resolve) => {
      setDialog({
        type: "confirm",
        title: options.title || "",
        message,
        confirmText: options.confirmText || "Confirm",
        cancelText: options.cancelText || "Cancel",
        isDanger: !!options.isDanger,
        resolve,
      });
    });
  }, []);

  const handleClose = (result) => {
    if (dialog?.resolve) dialog.resolve(result);
    setDialog(null);
  };

  return (
    <DialogContext.Provider value={{ showAlert, showConfirm }}>
      {children}

      {dialog && (
        <div
          onClick={() =>
            handleClose(dialog.type === "alert" ? undefined : false)
          }
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(28, 7, 0, 0.45)",
            backdropFilter: "blur(4px)",
            zIndex: 50000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: "#fffce3",
              maxWidth: "420px",
              width: "100%",
              borderRadius: "24px",
              padding: "2rem",
              boxShadow: "0 20px 45px rgba(28, 7, 0, 0.25)",
              border: `1px solid ${dialog.isDanger ? "#c0392b" : "#caaff3"}`,
              position: "relative",
              color: "#1c0700",
              fontFamily: "Satoshi, sans-serif",
            }}
          >
            <button
              onClick={() =>
                handleClose(dialog.type === "alert" ? undefined : false)
              }
              style={{
                position: "absolute",
                top: "16px",
                right: "16px",
                background: "none",
                border: "none",
                cursor: "pointer",
                opacity: 0.45,
                color: "#1c0700",
                padding: "4px",
              }}
            >
              <X size={20} />
            </button>

            {dialog.title && (
              <h3
                style={{
                  margin: "0 0 0.75rem 0",
                  fontFamily: "Harmond-SemiBoldCondensed",
                  fontSize: "1.6rem",
                  color: dialog.isDanger ? "#c0392b" : "#1c0700",
                }}
              >
                {dialog.title}
              </h3>
            )}

            <p
              style={{
                margin: "0 0 1.75rem 0",
                fontSize: "0.95rem",
                lineHeight: 1.5,
                whiteSpace: "pre-wrap",
              }}
            >
              {dialog.message}
            </p>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "10px",
              }}
            >
              {dialog.type === "confirm" && (
                <button
                  onClick={() => handleClose(false)}
                  style={{
                    padding: "10px 20px",
                    borderRadius: "100px",
                    border: "1px solid rgba(28, 7, 0, 0.2)",
                    backgroundColor: "transparent",
                    color: "#1c0700",
                    fontWeight: "600",
                    fontSize: "0.85rem",
                    cursor: "pointer",
                  }}
                >
                  {dialog.cancelText}
                </button>
              )}
              <button
                onClick={() =>
                  handleClose(dialog.type === "alert" ? undefined : true)
                }
                style={{
                  padding: "10px 24px",
                  borderRadius: "100px",
                  border: "none",
                  backgroundColor: dialog.isDanger ? "#c0392b" : "#9960a8",
                  color: "#ffffff",
                  fontWeight: "700",
                  fontSize: "0.85rem",
                  cursor: "pointer",
                }}
              >
                {dialog.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}
    </DialogContext.Provider>
  );
}

export function useDialog() {
  const ctx = useContext(DialogContext);
  if (!ctx) {
    throw new Error("useDialog must be used inside a DialogProvider");
  }
  return ctx;
}
