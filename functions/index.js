const {
  onCall,
  onRequest,
  HttpsError,
} = require("firebase-functions/v2/https");
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { logger } = require("firebase-functions"); // Added for better logging
const admin = require("firebase-admin");
const PDFDocument = require("pdfkit");
const nodemailer = require("nodemailer");

const stripe = require("stripe")(
  process.env.STRIPE_SECRET_KEY || "placeholder_key_for_analysis",
);

if (!admin.apps.length) {
  admin.initializeApp();
}
const db = admin.firestore();

// --- AUTH & ROLE HELPERS ---
const assertFullAdmin = async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Login required.");
  }
  const userSnap = await db.collection("users").doc(request.auth.uid).get();
  if (!userSnap.exists || userSnap.data().role !== "admin") {
    throw new HttpsError("permission-denied", "Admin access required.");
  }
  return userSnap.data();
};

const assertCourseAdmin = async (request, coursePath = "") => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Login required.");
  }
  const userSnap = await db.collection("users").doc(request.auth.uid).get();
  if (!userSnap.exists) {
    throw new HttpsError("permission-denied", "Unauthorized.");
  }
  const data = userSnap.data();
  if (data.role === "admin") return data;

  const normalizedPath = coursePath.startsWith("/")
    ? coursePath
    : `/${coursePath}`;
  const allowed = data.allowedCourses || [];
  const basePrefix = normalizedPath.split("-")[0];

  if (
    data.role === "course_admin" &&
    (allowed.includes(normalizedPath) || allowed.includes(basePrefix))
  ) {
    return data;
  }
  throw new HttpsError("permission-denied", "Course admin access required.");
};

// --- CONFIGURATION & MAPPINGS ---

const courseMapping = {
  "/pottery": "pottery tuesdays",
  "/artistic-vision": "artistic vision",
  "/get-ink": "get ink!",
  "/singing": "vocal coaching",
  "/extended-voice-lab": "extended voice lab",
  "/performing-words": "performing words",
  "/singing-basics": "singing basics weekend",
  "/digitalkueche": "digitalkueche",
};

const getCleanCourseKey = (path) =>
  courseMapping[path] || path.replace(/\//g, "");

const generatePackCode = () =>
  Math.random().toString(36).substring(2, 10).toUpperCase();

const formatDate = (dateStr) => {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  return parts.length === 3 ? `${parts[2]}.${parts[1]}.${parts[0]}` : dateStr;
};

// NEW HELPER: Resolves the correct name and email for a specific booking
const getAttendeeRecipient = (booking, userData) => {
  const mainEmail = userData?.email || booking.guestEmail;
  const mainName = userData?.firstName || booking.guestName || "Customer";

  // If it's a linked profile and not the main user
  if (
    booking.profileId &&
    booking.profileId !== "main" &&
    userData?.linkedProfiles
  ) {
    const profile = userData.linkedProfiles.find(
      (p) => p.id === booking.profileId,
    );
    if (profile) {
      return {
        email: profile.email || mainEmail, // Use specific email if exists, else fallback
        name: profile.firstName || mainName,
      };
    }
  }
  return { email: mainEmail, name: mainName };
};

const getGoogleCalLink = (title, dateStr) => {
  if (!dateStr) return "#";
  const start = dateStr.replace(/-/g, "");
  const d = new Date(dateStr);
  d.setDate(d.getDate() + 1);
  const end = d.toISOString().split("T")[0].replace(/-/g, "");
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent("Atelier Sinnesküche: " + title)}&dates=${start}/${end}`;
};

// --- DYNAMIC EMAIL TEMPLATE FETCHER ---
const getTemplate = async (transaction, typeId, lang) => {
  const ref = db.collection("settings").doc("email_templates");
  const snap = await (transaction ? transaction.get(ref) : ref.get());

  const defaults = {
    pack_purchase_user: {
      en: {
        subject: "Your Session Pack: {courseKey}",
        body: `<div style="font-family: Arial, sans-serif; color: #1c0700; max-width: 600px; margin: 0 auto; background-color: #fffce3; padding: 30px; border-radius: 8px;">\n  <h2 style="color: #4e5f28;">Purchase Successful!</h2>\n  <p>Hi {userName},</p>\n  <p>Thank you for purchasing a {packSize}-Session Pack for <strong>{courseKey}</strong>.</p>\n  <div style="background-color: rgba(78, 95, 40, 0.1); padding: 20px; border-radius: 12px; text-align: center; margin: 20px 0; border: 1px solid #4e5f28;">\n    <p style="margin: 0; font-size: 32px; font-weight: bold; color: #4e5f28;">+{netIncrease} Credits</p>\n  </div>\n  <p>Your credits have been added to your profile.</p>\n  <br/><p>Herzliche Grüße,<br/>Atelier Sinnesküche</p>\n</div>`,
      },
      de: {
        subject: "Dein Session-Pack: {courseKey}",
        body: `<div style="font-family: Arial, sans-serif; color: #1c0700; max-width: 600px; margin: 0 auto; background-color: #fffce3; padding: 30px; border-radius: 8px;">\n  <h2 style="color: #4e5f28;">Kauf erfolgreich!</h2>\n  <p>Hallo {userName},</p>\n  <p>Vielen Dank für den Kauf einer {packSize}er Karte für <strong>{courseKey}</strong>.</p>\n  <div style="background-color: rgba(78, 95, 40, 0.1); padding: 20px; border-radius: 12px; text-align: center; margin: 20px 0; border: 1px solid #4e5f28;">\n    <p style="margin: 0; font-size: 32px; font-weight: bold; color: #4e5f28;">+{netIncrease} Credits</p>\n  </div>\n  <p>Dein Guthaben wurde deinem Profil hinzugefügt.</p>\n  <br/><p>Herzliche Grüße,<br/>Atelier Sinnesküche</p>\n</div>`,
      },
    },
    pack_purchase_guest: {
      en: {
        subject: "Your Code for {courseKey}",
        body: `<div style="font-family: Arial, sans-serif; color: #1c0700; max-width: 600px; margin: 0 auto; background-color: #fffce3; padding: 30px; border-radius: 8px;">\n  <h2 style="color: #4e5f28;">Thank you for your purchase!</h2>\n  <p>Hi {userName},</p>\n  <p>Here is your code for the {packSize}-Session Pack (<strong>{courseKey}</strong>):</p>\n  <div style="background-color: rgba(202, 175, 243, 0.2); padding: 20px; border-radius: 12px; text-align: center; margin: 20px 0; border: 1px solid #caaff3;">\n    <p style="margin: 0; font-size: 32px; font-weight: bold; color: #9960a8; letter-spacing: 4px;">{newCode}</p>\n  </div>\n  <p>You have <strong>{netIncrease} credits</strong> remaining.</p>\n  {registrationCTA}\n  <br/><p>Herzliche Grüße,<br/>Atelier Sinnesküche</p>\n</div>`,
      },
      de: {
        subject: "Dein Code für {courseKey}",
        body: `<div style="font-family: Arial, sans-serif; color: #1c0700; max-width: 600px; margin: 0 auto; background-color: #fffce3; padding: 30px; border-radius: 8px;">\n  <h2 style="color: #4e5f28;">Vielen Dank für deinen Einkauf!</h2>\n  <p>Hallo {userName},</p>\n  <p>Hier ist dein Code für die {packSize}er Karte (<strong>{courseKey}</strong>):</p>\n  <div style="background-color: rgba(202, 175, 243, 0.2); padding: 20px; border-radius: 12px; text-align: center; margin: 20px 0; border: 1px solid #caaff3;">\n    <p style="margin: 0; font-size: 32px; font-weight: bold; color: #9960a8; letter-spacing: 4px;">{newCode}</p>\n  </div>\n  <p>Du hast noch <strong>{netIncrease} Guthaben</strong> übrig.</p>\n  {registrationCTA}\n  <br/><p>Herzliche Grüße,<br/>Atelier Sinnesküche</p>\n</div>`,
      },
    },
    pack_purchase_gift: {
      en: {
        subject: "Your Gift Card for {courseKey}",
        body: `<div style="font-family: Arial, sans-serif; color: #1c0700; max-width: 600px; margin: 0 auto; background-color: #fffce3; padding: 30px; border-radius: 8px;">\n  <h2 style="color: #4e5f28;">Here is your Gift Card!</h2>\n  <p>Hi {userName},</p>\n  <p>Thank you for purchasing a {packSize}-Session Gift Card for <strong>{recipientName}</strong> (<strong>{courseKey}</strong>).</p>\n  <p>Here is the code you can forward to them:</p>\n  <div style="background-color: rgba(202, 175, 243, 0.2); padding: 20px; border-radius: 12px; text-align: center; margin: 20px 0; border: 1px solid #caaff3;">\n    <p style="margin: 0; font-size: 32px; font-weight: bold; color: #9960a8; letter-spacing: 4px;">{newCode}</p>\n  </div>\n  <p>They can redeem this code during checkout on our website.</p>\n  <br/><p>Herzliche Grüße,<br/>Atelier Sinnesküche</p>\n</div>`,
      },
      de: {
        subject: "Dein Geschenkgutschein für {courseKey}",
        body: `<div style="font-family: Arial, sans-serif; color: #1c0700; max-width: 600px; margin: 0 auto; background-color: #fffce3; padding: 30px; border-radius: 8px;">\n  <h2 style="color: #4e5f28;">Hier ist dein Geschenkgutschein!</h2>\n  <p>Hallo {userName},</p>\n  <p>Vielen Dank für den Kauf eines {packSize}er Kurspakets als Geschenk für <strong>{recipientName}</strong> (<strong>{courseKey}</strong>).</p>\n  <p>Hier ist der Code, den du weiterleiten kannst:</p>\n  <div style="background-color: rgba(202, 175, 243, 0.2); padding: 20px; border-radius: 12px; text-align: center; margin: 20px 0; border: 1px solid #caaff3;">\n    <p style="margin: 0; font-size: 32px; font-weight: bold; color: #9960a8; letter-spacing: 4px;">{newCode}</p>\n  </div>\n  <p>Der Code kann bei der nächsten Buchung auf unserer Website eingelöst werden.</p>\n  <br/><p>Herzliche Grüße,<br/>Atelier Sinnesküche</p>\n</div>`,
      },
    },
    booking_confirmation_user: {
      en: {
        subject: "Confirmation: {courseKey}",
        body: `<div style="font-family: Arial, sans-serif; color: #1c0700; max-width: 600px; margin: 0 auto; background-color: #fffce3; padding: 30px; border-radius: 8px;">\n  <h2 style="color: #4e5f28;">Booking Confirmed!</h2>\n  <p style="font-weight: bold; color: #9960a8;">This email is your ticket.</p>\n  <p>Hi {userName},</p>\n  <div style="background-color: rgba(202, 175, 243, 0.2); padding: 20px; border-radius: 12px; margin: 20px 0; border: 1px solid #caaff3;">\n    <ul style="margin: 0; padding: 0;">{datesHtml}</ul>\n  </div>\n  <p><strong>Location:</strong> Sägestrasse 11, 8952 Schlieren</p>\n  <p>You can also view and manage all your bookings directly on your <a href="{profileUrl}" style="color: #9960a8; font-weight: bold;">profile on our website</a>.</p>\n  <br/><p>Herzliche Grüße,<br/>Atelier Sinnesküche</p>\n</div>`,
      },
      de: {
        subject: "Bestätigung: {courseKey}",
        body: `<div style="font-family: Arial, sans-serif; color: #1c0700; max-width: 600px; margin: 0 auto; background-color: #fffce3; padding: 30px; border-radius: 8px;">\n  <h2 style="color: #4e5f28;">Buchung bestätigt!</h2>\n  <p style="font-weight: bold; color: #9960a8;">Diese E-Mail ist dein Ticket.</p>\n  <p>Hallo {userName},</p>\n  <div style="background-color: rgba(202, 175, 243, 0.2); padding: 20px; border-radius: 12px; margin: 20px 0; border: 1px solid #caaff3;">\n    <ul style="margin: 0; padding: 0;">{datesHtml}</ul>\n  </div>\n  <p><strong>Standort:</strong> Sägestrasse 11, 8952 Schlieren</p>\n  <p>Du kannst alle deine Buchungen auch jederzeit in deinem <a href="{profileUrl}" style="color: #9960a8; font-weight: bold;">Profil auf unserer Website</a> einsehen.</p>\n  <br/><p>Herzliche Grüße,<br/>Atelier Sinnesküche</p>\n</div>`,
      },
    },
    booking_confirmation_guest: {
      en: {
        subject: "Confirmation: {courseKey}",
        body: `<div style="font-family: Arial, sans-serif; color: #1c0700; max-width: 600px; margin: 0 auto; background-color: #fffce3; padding: 30px; border-radius: 8px;">\n  <h2 style="color: #4e5f28;">Booking Confirmed!</h2>\n  <p style="font-weight: bold; color: #9960a8;">This email is your ticket.</p>\n  <p>Hi {userName},</p>\n  <div style="background-color: rgba(202, 175, 243, 0.2); padding: 20px; border-radius: 12px; margin: 20px 0; border: 1px solid #caaff3;">\n    <ul style="margin: 0; padding: 0;">{datesHtml}</ul>\n  </div>\n  <p><strong>Standort:</strong> Sägestrasse 11, 8952 Schlieren</p>\n  {registrationCTA}\n  <br/><p>Herzliche Grüße,<br/>Atelier Sinnesküche</p>\n</div>`,
      },
      de: {
        subject: "Bestätigung: {courseKey}",
        body: `<div style="font-family: Arial, sans-serif; color: #1c0700; max-width: 600px; margin: 0 auto; background-color: #fffce3; padding: 30px; border-radius: 8px;">\n  <h2 style="color: #4e5f28;">Buchung bestätigt!</h2>\n  <p style="font-weight: bold; color: #9960a8;">Diese E-Mail ist dein Ticket.</p>\n  <p>Hallo {userName},</p>\n  <div style="background-color: rgba(202, 175, 243, 0.2); padding: 20px; border-radius: 12px; margin: 20px 0; border: 1px solid #caaff3;">\n    <ul style="margin: 0; padding: 0;">{datesHtml}</ul>\n  </div>\n  <p><strong>Standort:</strong> Sägestrasse 11, 8952 Schlieren</p>\n  {registrationCTA}\n  <br/><p>Herzliche Grüße,<br/>Atelier Sinnesküche</p>\n</div>`,
      },
    },
    cancellation_user: {
      en: {
        subject: "Session Cancelled: {courseKey}",
        body: `<div style="font-family: Arial, sans-serif; color: #1c0700; max-width: 600px; margin: 0 auto; background-color: #fffce3; padding: 30px; border-radius: 8px;">\n  <h2 style="color: #ff4d4d;">Session Cancelled</h2>\n  <p>Hi {userName},</p>\n  <p>The session for <strong>{courseKey}</strong> on <strong>{courseDate}</strong> has been cancelled.</p>\n  <p>We have automatically credited <strong>1 session</strong> back to your profile.</p>\n  {addonRefundHtml}\n  <br/><p>Herzliche Grüße,<br/>Atelier Sinnesküche</p>\n</div>`,
      },
      de: {
        subject: "Termin abgesagt: {courseKey}",
        body: `<div style="font-family: Arial, sans-serif; color: #1c0700; max-width: 600px; margin: 0 auto; background-color: #fffce3; padding: 30px; border-radius: 8px;">\n  <h2 style="color: #ff4d4d;">Termin abgesagt</h2>\n  <p>Hallo {userName},</p>\n  <p>wir müssen dir leider mitteilen, dass der Termin für <strong>{courseKey}</strong> am <strong>{courseDate}</strong> abgesagt wurde.</p>\n  <p>Wir haben deinem Profil automatisch <strong>1 Termin(e)</strong> gutgeschrieben, damit du dir ganz einfach ein neues Datum aussuchen kannst.</p>\n  {addonRefundHtml}\n  <br/><p>Liebe Grüße,<br/>Dein Atelier Sinnesküche Team</p>\n</div>`,
      },
    },
    cancellation_guest: {
      en: {
        subject: "Session Cancelled: {courseKey}",
        body: `<div style="font-family: Arial, sans-serif; color: #1c0700; max-width: 600px; margin: 0 auto; background-color: #fffce3; padding: 30px; border-radius: 8px;">\n  <h2 style="color: #ff4d4d;">Session Cancelled</h2>\n  <p>Hi {userName},</p>\n  <p>The session for <strong>{courseKey}</strong> on <strong>{courseDate}</strong> has been cancelled.</p>\n  <p>As a guest, here is your unique code to redeem your refunded session on our website:</p>\n  <div style="background-color: rgba(202, 175, 243, 0.2); padding: 20px; border-radius: 12px; text-align: center; margin: 20px 0;">\n    <p style="font-size: 24px; font-weight: bold; letter-spacing: 2px; color: #9960a8; margin: 0;">{refundCode}</p>\n  </div>\n  <p>You can apply this code during your next checkout.</p>\n  {addonRefundHtml}\n  <br/><p>Herzliche Grüße,<br/>Atelier Sinnesküche</p>\n</div>`,
      },
      de: {
        subject: "Termin abgesagt: {courseKey}",
        body: `<div style="font-family: Arial, sans-serif; color: #1c0700; max-width: 600px; margin: 0 auto; background-color: #fffce3; padding: 30px; border-radius: 8px;">\n  <h2 style="color: #ff4d4d;">Termin abgesagt</h2>\n  <p>Hallo {userName},</p>\n  <p>wir müssen dir leider mitteilen, dass der Termin für <strong>{courseKey}</strong> am <strong>{courseDate}</strong> abgesagt wurde.</p>\n  <p>Da du als Gast gebucht hast, haben wir einen Code für dich erstellt, mit dem du deine erstatteten Termine auf unserer Website einlösen kannst:</p>\n  <div style="background-color: rgba(202, 175, 243, 0.2); padding: 20px; border-radius: 12px; text-align: center; margin: 20px 0;">\n    <p style="font-size: 24px; font-weight: bold; letter-spacing: 2px; color: #9960a8; margin: 0;">{refundCode}</p>\n  </div>\n  <p>Gib diesen Code einfach bei deiner nächsten Buchung an der Kasse ein. Wir hoffen, dich bald bei uns im Studio zu sehen!</p>\n  {addonRefundHtml}\n  <br/><p>Liebe Grüße,<br/>Dein Atelier Sinnesküche Team</p>\n</div>`,
      },
    },
    instructor_availability: {
      en: {
        subject: "Instructor Availability: {courseKey}",
        body: `<div style="font-family: Arial; padding: 30px; background-color: #fffce3; border: 1px solid #caaff3; border-radius: 12px; color: #1c0700;">\n  <h2 style="color: #4e5f28;">Availability Requested</h2>\n  <p>Hi {firstName},</p>\n  <p>The schedule for <strong>{courseKey}</strong> is being prepared. Please log in to the admin panel to mark your available dates.</p>\n  <div style="margin-top: 25px; text-align: center;">\n      <a href="{adminUrl}" style="display: inline-block; padding: 12px 25px; background-color: #9960a8; color: #fffce3; text-decoration: none; border-radius: 100px; font-weight: bold;">Open Schedule</a>\n  </div>\n  <br/><p>Best,<br/>Atelier Sinnesküche Team</p>\n</div>`,
      },
      de: {
        subject: "Instructor Availability: {courseKey}",
        body: `<div style="font-family: Arial; padding: 30px; background-color: #fffce3; border: 1px solid #caaff3; border-radius: 12px; color: #1c0700;">\n  <h2 style="color: #4e5f28;">Verfügbarkeit angefragt</h2>\n  <p>Hallo {firstName},</p>\n  <p>Der Stundenplan für <strong>{courseKey}</strong> wird vorbereitet. Bitte logge dich im Admin-Bereich ein, um deine verfügbaren Termine zu markieren.</p>\n  <div style="margin-top: 25px; text-align: center;">\n      <a href="{adminUrl}" style="display: inline-block; padding: 12px 25px; background-color: #9960a8; color: #fffce3; text-decoration: none; border-radius: 100px; font-weight: bold;">Zum Stundenplan</a>\n  </div>\n  <br/><p>Herzliche Grüße,<br/>Atelier Sinnesküche Team</p>\n</div>`,
      },
    },
    instructor_schedule: {
      en: {
        subject: "Work Schedule: {courseKey}",
        body: `<div style="font-family: Arial; padding: 30px; background-color: #fffce3; border: 1px solid #caaff3; border-radius: 12px; color: #1c0700;">\n  <h2 style="color: #4e5f28;">Your Teaching Schedule</h2>\n  <p>Hi {firstName},</p>\n  <p>The schedule for <strong>{courseKey}</strong> is finalized. You are assigned to the following dates:</p>\n  <ul style="padding: 0; margin: 0;">{scheduleList}</ul>\n  <div style="margin-top: 25px; text-align: center;">\n      <a href="{profileUrl}" style="display: inline-block; padding: 12px 25px; background-color: #9960a8; color: #fffce3; text-decoration: none; border-radius: 100px; font-weight: bold;">View on My Profile</a>\n  </div>\n  <br/><p>Herzliche Grüße,<br/>Atelier Sinnesküche Team</p>\n</div>`,
      },
      de: {
        subject: "Work Schedule: {courseKey}",
        body: `<div style="font-family: Arial; padding: 30px; background-color: #fffce3; border: 1px solid #caaff3; border-radius: 12px; color: #1c0700;">\n  <h2 style="color: #4e5f28;">Dein Stundenplan</h2>\n  <p>Hallo {firstName},</p>\n  <p>Der Stundenplan für <strong>{courseKey}</strong> steht fest. Du bist für die folgenden Termine eingeteilt:</p>\n  <ul style="padding: 0; margin: 0;">{scheduleList}</ul>\n  <div style="margin-top: 25px; text-align: center;">\n      <a href="{profileUrl}" style="display: inline-block; padding: 12px 25px; background-color: #9960a8; color: #fffce3; text-decoration: none; border-radius: 100px; font-weight: bold;">Zum Profil</a>\n  </div>\n  <br/><p>Herzliche Grüße,<br/>Atelier Sinnesküche Team</p>\n</div>`,
      },
    },
  };

  const data = snap.exists ? snap.data() : null;
  if (data && data[typeId] && data[typeId][lang]) {
    return data[typeId][lang];
  }
  return defaults[typeId][lang] || defaults[typeId]["en"];
};

const replaceVars = (str, replacements) => {
  let result = str || ""; // Ensure str isn't null/undefined
  for (const [key, value] of Object.entries(replacements)) {
    result = result.split(key).join(value || "");
  }
  return result;
};

const getRegistrationCTA = (lang, email, origin) => {
  if (!origin || !email) return "";
  const regUrl = `${origin}/register-guest?email=${encodeURIComponent(email)}`;
  const text =
    lang === "de"
      ? "Möchtest du deine Buchungen und Guthaben an einem Ort verwalten? Erstelle jetzt ein Profil und verknüpfe diesen Kauf automatisch."
      : "Want to manage your bookings and credits in one place? Create a profile now and automatically link this purchase.";
  const btnText = lang === "de" ? "Profil erstellen" : "Create Profile";

  return `
    <div style="margin-top: 30px; padding: 20px; border: 1px dashed #caaff3; background-color: rgba(202, 175, 243, 0.05); border-radius: 12px; text-align: center;">
      <p style="font-size: 14px; margin-bottom: 15px; color: #1c0700;">${text}</p>
      <a href="${regUrl}" style="display: inline-block; padding: 12px 25px; background-color: #9960a8; color: #fffce3; text-decoration: none; border-radius: 100px; font-weight: bold; font-size: 14px;">${btnText}</a>
    </div>
  `;
};

// --- EMAIL SENDING HELPERS ---

const sendUserPackEmail = async (
  transaction,
  email,
  name,
  courseKey,
  packSize,
  netIncrease,
  lang,
) => {
  if (!email) return;
  const template = await getTemplate(transaction, "pack_purchase_user", lang);

  const replacements = {
    "{userName}": name,
    "{courseKey}": courseKey,
    "{packSize}": packSize,
    "{netIncrease}": netIncrease,
  };

  const mailRef = db.collection("mail").doc();
  const mailData = {
    to: email,
    message: {
      subject: replaceVars(template.subject, replacements),
      html: replaceVars(template.body, replacements),
    },
  };
  if (transaction) transaction.set(mailRef, mailData);
  else await mailRef.set(mailData);
};

const generateGiftCardPDF = (
  code,
  recipientName,
  courseKey,
  packSize,
  lang,
) => {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: [600, 400], margin: 0 });
      let buffers = [];
      doc.on("data", buffers.push.bind(buffers));
      doc.on("end", () => {
        const pdfData = Buffer.concat(buffers);
        resolve(pdfData.toString("base64"));
      });

      // Background
      doc.rect(0, 0, 600, 400).fill("#fdf8e1");

      // Border
      doc.roundedRect(20, 20, 560, 360, 24).lineWidth(3).stroke("#9960a8");

      // Title
      const title = lang === "de" ? "Geschenkgutschein" : "Gift Card";
      doc
        .font("Helvetica-Bold")
        .fontSize(40)
        .fillColor("#4e5f28")
        .text(title, 0, 70, { align: "center" });

      // Subtitle (Recipient)
      const sub = lang === "de" ? "Für:" : "For:";
      if (
        recipientName &&
        recipientName !== "Someone" &&
        recipientName !== "Jemanden"
      ) {
        doc
          .font("Helvetica-Bold")
          .fontSize(20)
          .fillColor("#1c0700")
          .text(`${sub} ${recipientName}`, 0, 135, { align: "center" });
      }

      // Course/Pack info
      const pdfPackLabel =
        Number(packSize) === 1
          ? lang === "de"
            ? `1 Einzeltermin - ${courseKey}`
            : `1 Session - ${courseKey}`
          : `${packSize} Session Pack - ${courseKey}`;
      doc
        .font("Helvetica")
        .fontSize(14)
        .fillColor("#1c0700")
        .text(pdfPackLabel, 0, 175, {
          align: "center",
          opacity: 0.8,
        });

      // Code Box Background
      doc.rect(150, 230, 300, 70).fillOpacity(0.5).fill("#ffffff");

      // Code Box Dashed Border
      doc.save(); // Save context before dashing
      doc
        .rect(150, 230, 300, 70)
        .dash(8, { space: 6 })
        .lineWidth(2)
        .strokeOpacity(1)
        .stroke("#9960a8");
      doc.restore(); // Restore to solid lines for everything else

      // Code Text
      doc
        .font("Helvetica-Bold")
        .fontSize(28)
        .fillColor("#1c0700")
        .text(code, 0, 252, { align: "center", characterSpacing: 10 });

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
};

const sendGiftCardEmail = async (
  transaction,
  email,
  name,
  courseKey,
  packSize,
  newCode,
  recipientName,
  lang,
) => {
  if (!email) return;
  const template = await getTemplate(transaction, "pack_purchase_gift", lang);

  const replacements = {
    "{userName}": name,
    "{courseKey}": courseKey,
    "{packSize}": packSize,
    "{newCode}": newCode,
    "{recipientName}": recipientName,
  };

  // Generate the PDF as a base64 string
  const pdfBase64 = await generateGiftCardPDF(
    newCode,
    recipientName,
    courseKey,
    packSize,
    lang,
  );

  const mailRef = db.collection("mail").doc();
  const mailData = {
    to: email,
    message: {
      subject: replaceVars(template.subject, replacements),
      html: replaceVars(template.body, replacements),
      attachments: [
        {
          filename: `GiftCard_${newCode}.pdf`,
          content: pdfBase64,
          encoding: "base64",
        },
      ],
    },
  };

  if (transaction) transaction.set(mailRef, mailData);
  else await mailRef.set(mailData);
};

const sendGuestPackCodeEmail = async (
  transaction,
  email,
  name,
  courseKey,
  packSize,
  netIncrease,
  newCode,
  lang,
  origin,
) => {
  if (!email) return;
  const template = await getTemplate(transaction, "pack_purchase_guest", lang);

  const replacements = {
    "{userName}": name,
    "{courseKey}": courseKey,
    "{packSize}": packSize,
    "{newCode}": newCode,
    "{netIncrease}": netIncrease,
    "{registrationCTA}": getRegistrationCTA(lang, email, origin),
  };

  const mailRef = db.collection("mail").doc();
  const mailData = {
    to: email,
    message: {
      subject: replaceVars(template.subject, replacements),
      html: replaceVars(template.body, replacements),
    },
  };
  if (transaction) transaction.set(mailRef, mailData);
  else await mailRef.set(mailData);
};

const sendBookingEmail = async (
  transaction,
  mainEmail,
  mainName,
  coursePath,
  dates,
  lang,
  isGuest,
  origin,
  userData = null,
) => {
  if (!mainEmail || dates.length === 0) return;

  // 1. Fetch Course Settings for all unique links involved in this booking
  const uniqueLinks = [...new Set(dates.map((d) => d.link || coursePath))];
  const settingsMap = {};
  for (const link of uniqueLinks) {
    const cId = link.replace(/\//g, "");
    const sRef = db.collection("course_settings").doc(cId);
    const sSnap = await (transaction ? transaction.get(sRef) : sRef.get());
    if (sSnap.exists) {
      settingsMap[link] = sSnap.data();
    }
  }

  // Determine an overarching courseKey for the subject/header
  let overarchingCourseKey = getCleanCourseKey(coursePath);
  if (uniqueLinks.length === 1) {
    const sData = settingsMap[uniqueLinks[0]];
    if (sData) {
      overarchingCourseKey =
        sData[`name${lang === "en" ? "En" : "De"}`] ||
        sData.courseName ||
        overarchingCourseKey;
    }
  } else {
    overarchingCourseKey = lang === "de" ? "Deine Kurse" : "Your Courses";
  }

  // 2. Group tickets by recipient (Email + Name)
  const recipientGroups = {};
  dates.forEach((d) => {
    const { email, name } = getAttendeeRecipient(
      { ...d, guestEmail: mainEmail, guestName: mainName },
      userData,
    );
    const key = `${email}_${name}`;
    if (!recipientGroups[key])
      recipientGroups[key] = { email, name, tickets: [] };
    recipientGroups[key].tickets.push(d);
  });

  const typeId = isGuest
    ? "booking_confirmation_guest"
    : "booking_confirmation_user";
  const template = await getTemplate(transaction, typeId, lang);

  // 3. Send one email per group
  for (const key in recipientGroups) {
    const { email, name, tickets } = recipientGroups[key];

    // Group tickets by course link to create clean headers
    const ticketsByLink = {};
    tickets.forEach((d) => {
      const link = d.link || coursePath;
      if (!ticketsByLink[link]) ticketsByLink[link] = [];
      ticketsByLink[link].push(d);
    });

    let datesHtml = "";

    for (const link in ticketsByLink) {
      const linkTickets = ticketsByLink[link];
      const settings = settingsMap[link] || {};
      const courseName =
        settings[`name${lang === "en" ? "En" : "De"}`] ||
        settings.courseName ||
        getCleanCourseKey(link);
      const specialEvents = settings.specialEvents || [];

      // Create a specific block for this course
      datesHtml += `
        <li style="margin-bottom: 15px; list-style: none; padding: 15px; background: #ffffff; border-radius: 8px; border: 1px solid #caaff3;">
          <div style="font-size: 13px; font-weight: 900; text-transform: uppercase; color: #9960a8; margin-bottom: 8px; border-bottom: 1px dashed rgba(202, 175, 243, 0.5); padding-bottom: 8px;">${courseName}</div>
          <div style="display: flex; flex-direction: column; gap: 8px;">`;

      linkTickets.forEach((d) => {
        const fDate = formatDate(d.date);

        // Resolve specific Add-on names for this course
        let addonsHtml = "";
        if (d.selectedAddons && d.selectedAddons.length > 0) {
          addonsHtml = `<div style="font-size: 13px; color: #9960a8; margin-top: 4px; padding-left: 10px;">`;
          d.selectedAddons.forEach((addon) => {
            const addonId = typeof addon === "string" ? addon : addon.id;
            const addonTime = typeof addon === "object" ? addon.time : null;

            const match = specialEvents.find(
              (se) => String(se.id) === String(addonId),
            );
            const displayName = match
              ? lang === "de"
                ? match.nameDe
                : match.nameEn
              : addonId;

            addonsHtml += `<div>+ ${displayName}${addonTime ? ` (${addonTime})` : ""}</div>`;
          });
          addonsHtml += `</div>`;
        }

        datesHtml += `
          <div style="padding: 4px 0;">
            <strong style="color: #1c0700;">${fDate}${d.time ? ` | ${d.time}` : ""}</strong>
            ${addonsHtml}
          </div>`;
      });

      datesHtml += `</div></li>`;
    }

    const mailRef = db.collection("mail").doc();
    const mailData = {
      to: email,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      message: {
        subject: replaceVars(template.subject, {
          "{courseKey}": overarchingCourseKey,
        }),
        html: replaceVars(template.body, {
          "{userName}": name,
          "{courseKey}": overarchingCourseKey,
          "{datesHtml}": `<ul style="margin: 0; padding: 0;">${datesHtml}</ul>`,
          "{registrationCTA}": isGuest
            ? getRegistrationCTA(lang, email, origin)
            : "",
          "{profileUrl}": `${origin}/profile`,
        }),
      },
    };

    if (transaction) transaction.set(mailRef, mailData);
    else await mailRef.set(mailData);
  }
};

const sendCancellationEmail = async (
  transaction,
  email,
  name,
  courseKey,
  date,
  lang,
  code = null,
  amount = 1,
  origin,
  addonRefundValue = 0,
  addonPromoCode = null,
) => {
  if (!email) return;

  const typeId = code ? "cancellation_guest" : "cancellation_user";
  const template = await getTemplate(transaction, typeId, lang);

  const addonRefundHtml = addonPromoCode
    ? lang === "de"
      ? `<div style="background-color: rgba(78, 95, 40, 0.1); padding: 15px; border-radius: 8px; margin-top: 15px; border: 1px dashed #4e5f28;"><strong>Zusätzliche Rückerstattung für Extras:</strong> Du erhältst einen Rabattcode im Wert von ${addonRefundValue} CHF für deine bezahlten Extras. Gib den Code <strong style="color: #4e5f28;">${addonPromoCode}</strong> bei deiner nächsten Buchung an der Kasse ein.</div>`
      : `<div style="background-color: rgba(78, 95, 40, 0.1); padding: 15px; border-radius: 8px; margin-top: 15px; border: 1px dashed #4e5f28;"><strong>Add-on Refund:</strong> You received a promo code worth ${addonRefundValue} CHF for your paid add-ons. Use code <strong style="color: #4e5f28;">${addonPromoCode}</strong> at checkout on your next booking.</div>`
    : "";

  const replacements = {
    "{userName}": name,
    "{courseKey}": courseKey,
    "{courseDate}": formatDate(date),
    "{refundCode}": code || "",
    "{refundAmount}": amount.toString(),
    "{addonRefundHtml}": addonRefundHtml,
  };

  const mailRef = db.collection("mail").doc();
  const mailData = {
    to: email,
    message: {
      subject: replaceVars(template.subject, replacements),
      html: replaceVars(template.body, replacements),
    },
  };

  if (transaction) transaction.set(mailRef, mailData);
  else await mailRef.set(mailData);
};

const sendFiringEmail = async (email, templateId, lang, replacements) => {
  if (!email) return;
  const template = await getTemplate(null, templateId, lang);
  await db.collection("mail").add({
    to: email,
    message: {
      subject: replaceVars(template.subject, replacements),
      html: replaceVars(template.body, replacements),
    },
  });
};

// ============================================================================
// 1. STRIPE CHECKOUT
// ============================================================================
exports.createStripeCheckout = onCall(
  { cors: true, secrets: ["STRIPE_SECRET_KEY"] },
  async (request) => {
    try {
      const {
        mode,
        packPrice,
        totalPrice,
        packSize,
        coursePath,
        guestInfo,
        currentLang,
        successUrl,
        cancelUrl,
        creditsToUse,
        baseUrl,
        profileId,
        profileName,
        promoCode,
        promoDiscountUsed,
        chunkCount,
      } = request.data;
      const userId = request.auth ? request.auth.uid : "GUEST_USER";
      const userEmail = request.auth
        ? request.auth.token.email
        : guestInfo?.email;

      const origin = baseUrl || "https://sinneskueche.ch";

      if (!request.auth && !guestInfo)
        throw new HttpsError("unauthenticated", "Login required.");

      // NEW: Fetch custom course name dynamically for Stripe receipt
      const cId = (coursePath || "").replace(/\//g, "");
      const sSnap = await db.collection("course_settings").doc(cId).get();
      const sData = sSnap.exists ? sSnap.data() : {};
      const dynamicCourseName =
        sData[`name${currentLang === "en" ? "En" : "De"}`] ||
        sData.courseName ||
        getCleanCourseKey(coursePath);

      const session = await stripe.checkout.sessions.create({
        customer_email: userEmail,
        line_items: [
          {
            price_data: {
              currency: "chf",
              product_data: {
                name:
                  mode === "pack"
                    ? request.data.packSummary ||
                      `${packSize}-Session Pack: ${dynamicCourseName}`
                    : `Sessions: ${dynamicCourseName}`,
              },
              unit_amount:
                mode === "pack"
                  ? Math.round(packPrice * 100)
                  : Math.round(totalPrice * 100),
            },
            quantity: 1,
          },
        ],
        mode: "payment",
        payment_intent_data: {
          metadata: {
            promoCode: promoCode || "",
          },
        },
        success_url: successUrl,
        cancel_url: cancelUrl,
        metadata: {
          userId,
          guestName: guestInfo
            ? `${guestInfo.firstName} ${guestInfo.lastName}`
            : "N/A",
          mode,
          packSize: packSize || 0,
          coursePath: coursePath || "unknown",
          currentLang: currentLang || "en",
          origin,
          creditsToUse: creditsToUse ? creditsToUse.toString() : "0",
          profileId: profileId || "main",
          profileName: profileName || "Main User",
          promoCode: promoCode || "",
          packCode: request.data.packCode || "",
          promoDiscountUsed: promoDiscountUsed
            ? promoDiscountUsed.toString()
            : "0",
          chunkCount: chunkCount || "0",
          // NEW: Attach each individual chunk to Stripe metadata
          ...(() => {
            const chunks = {};
            const count = parseInt(chunkCount || "0");
            for (let i = 0; i < count; i++) {
              chunks[`dates_chunk_${i}`] =
                request.data[`dates_chunk_${i}`] || "";
            }
            return chunks;
          })(),
        },
      });
      return { url: session.url };
    } catch (error) {
      logger.error("createStripeCheckout failed", error);
      throw new HttpsError("internal", error.message);
    }
  },
);

// ============================================================================
// 2. STRIPE WEBHOOK
// ============================================================================
exports.handleStripeWebhook = onRequest(
  { secrets: ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"] },
  async (req, res) => {
    const sig = req.headers["stripe-signature"];
    const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;
    let event;
    try {
      event = stripe.webhooks.constructEvent(req.rawBody, sig, endpointSecret);
    } catch (err) {
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      const paymentCheckRef = db
        .collection("processed_payments")
        .doc(session.id);

      try {
        let emailData = null;
        let isPackUser = false;
        let isPackGuest = false;

        // Retrieve actual line items and product details directly from Stripe
        const lineItems = await stripe.checkout.sessions.listLineItems(
          session.id,
          {
            expand: ["data.price.product"],
          },
        );
        const firstProduct = lineItems?.data?.[0]?.price?.product;
        const productName =
          (typeof firstProduct === "object" ? firstProduct?.name : "") || "";
        const productCategory =
          (typeof firstProduct === "object"
            ? firstProduct?.metadata?.category
            : "") || "";

        await db.runTransaction(async (transaction) => {
          const checkSnap = await transaction.get(paymentCheckRef);
          if (checkSnap.exists) return;

          const meta = session.metadata || {};
          const {
            userId,
            guestName,
            mode,
            packSize,
            coursePath,
            currentLang,
            origin,
            creditsToUse,
            profileId,
            packSummary,
            promoCode,
            packCode,
            chunkCount,
            category,
          } = meta;

          // Resolve category from session metadata, product metadata, or product name
          let resolvedCategory = category || coursePath;
          if (!resolvedCategory) {
            if (productCategory) {
              resolvedCategory = productCategory;
            } else if (productName.toLowerCase().includes("drink")) {
              resolvedCategory = "drinks";
            } else {
              resolvedCategory = "uncategorized";
            }
          }

          // 1. Bypass booking pipeline for custom links or catalog products (like Drinks)
          const isDirectStripeProduct = !coursePath && !packSize;
          if (mode === "custom_payment" || isDirectStripeProduct) {
            // It is safe to write and return here because no further reads occur
            transaction.set(db.collection("stripe_payments").doc(session.id), {
              amount: (session.amount_total || 0) / 100,
              currency: session.currency || "chf",
              category: resolvedCategory,
              customerEmail: session.customer_details?.email || "Unknown",
              createdAt: admin.firestore.FieldValue.serverTimestamp(),
            });

            transaction.set(paymentCheckRef, {
              processedAt: admin.firestore.FieldValue.serverTimestamp(),
              userId: userId || "GUEST_USER",
            });
            return;
          }

          const isMultiPack =
            packSize &&
            (packSize.toString().startsWith("{") ||
              packSize.toString().startsWith("["));
          const selectedPacksMap = isMultiPack ? JSON.parse(packSize) : null;
          const displayPackSize =
            packSummary || (isMultiPack ? "Session Packs" : packSize);

          // NEW: Reassemble the full JSON string from the chunks before parsing
          let fullDatesJson = "";
          const count = parseInt(chunkCount || "0");
          for (let i = 0; i < count; i++) {
            fullDatesJson += session.metadata[`dates_chunk_${i}`] || "";
          }

          const parsedDates = JSON.parse(fullDatesJson || "[]");
          const courseKey = getCleanCourseKey(coursePath);
          const lang = currentLang || "en";
          const email = session.customer_details.email;
          const isGuest = userId === "GUEST_USER";
          const parsedCreditsToUse = parseInt(creditsToUse || "0", 10);
          const targetProfileId = profileId || "main";

          let finalName = guestName;
          let userData = null;
          let userRef = null;
          let promoRef = null;
          let promoExists = false;
          let promoData = null; // <-- Added to hold data for Phase 2
          let packCodeRef = null;
          let packCodeExists = false;

          // ==========================================
          // PHASE 1: ALL READS (Must happen first!)
          // ==========================================
          if (promoCode) {
            // Search for the document where the 'code' field matches the promoCode string
            const promoQuerySnap = await transaction.get(
              db
                .collection("promo_codes")
                .where("code", "==", promoCode)
                .limit(1),
            );

            if (!promoQuerySnap.empty) {
              promoExists = true;
              promoRef = promoQuerySnap.docs[0].ref; // Grab the correct document reference
              promoData = promoQuerySnap.docs[0].data();
            }
          }

          if (packCode) {
            packCodeRef = db.collection("pack_codes").doc(packCode);
            const packCodeSnap = await transaction.get(packCodeRef);
            if (packCodeSnap.exists) {
              packCodeExists = true;
            }
          }

          if (!isGuest) {
            userRef = db.collection("users").doc(userId);
            const userSnap = await transaction.get(userRef);
            if (userSnap.exists) {
              userData = userSnap.data();
              finalName = userData.firstName || guestName;
              if (!userData.credits) userData.credits = {};
              if (!userData.linkedProfiles) userData.linkedProfiles = [];
            }
          }

          let packsToProcess = [];
          if (mode === "pack") {
            if (Array.isArray(selectedPacksMap)) {
              packsToProcess = selectedPacksMap;
            } else if (isMultiPack && selectedPacksMap) {
              packsToProcess = Object.entries(selectedPacksMap).map(
                ([k, v]) => ({
                  link: k,
                  packIdx: v,
                  profileId: profileId || "main",
                }),
              );
            } else {
              packsToProcess = [
                {
                  link: coursePath,
                  packIdx: null,
                  profileId: profileId || "main",
                },
              ];
            }
          }

          const settingsMap = {};
          for (const sp of packsToProcess) {
            if (!settingsMap[sp.link]) {
              const sRef = db
                .collection("course_settings")
                .doc(sp.link.replace(/\//g, ""));
              const sSnap = await transaction.get(sRef);
              settingsMap[sp.link] = sSnap.exists ? sSnap.data() : {};
            }
          }

          // ==========================================
          // PHASE 2: ALL WRITES
          // ==========================================

          // Log payment to Firestore (Moved from Phase 1 to fix transaction violation)
          transaction.set(db.collection("stripe_payments").doc(session.id), {
            amount: (session.amount_total || 0) / 100,
            currency: session.currency || "chf",
            category: resolvedCategory,
            customerEmail: session.customer_details?.email || "Unknown",
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
          });

          if (promoExists && promoData) {
            const discountUsed = parseFloat(
              session.metadata.promoDiscountUsed || "0",
            );

            // Only apply declining balance to single-use codes (like refunds or personal gift cards)
            if (
              promoData.discountType === "amount" &&
              discountUsed > 0 &&
              promoData.maxUses === 1
            ) {
              const remainingBalance =
                (promoData.discountValue || 0) - discountUsed;

              if (remainingBalance > 0) {
                transaction.update(promoRef, {
                  discountValue: remainingBalance,
                });
              } else {
                transaction.update(promoRef, {
                  timesUsed: admin.firestore.FieldValue.increment(1),
                });
              }
            } else {
              transaction.update(promoRef, {
                timesUsed: admin.firestore.FieldValue.increment(1),
              });
            }
          }

          const profileDeductions = {};
          parsedDates.forEach((d) => {
            const isCreditBooking = d.usedCredit || false;
            const cKey = getCleanCourseKey(d.link || coursePath);

            if (isCreditBooking && !isGuest && !packCodeExists) {
              const pid = d.profileId || "main";
              profileDeductions[pid] = profileDeductions[pid] || {};
              profileDeductions[pid][cKey] =
                (profileDeductions[pid][cKey] || 0) + 1;
            }

            transaction.set(db.collection("bookings").doc(), {
              userId,
              guestName: isGuest ? guestName : null,
              guestEmail: isGuest ? email : null,
              eventId: d.id,
              date: d.date,
              attendeeName: d.attendeeName || "Customer",
              profileId: d.profileId || "main",
              coursePath: d.link || coursePath,
              selectedAddons: d.selectedAddons || [],
              status: "confirmed",
              lang,
              usedCredit: isCreditBooking,
              promoCodeUsed: promoCode || null,
              timestamp: admin.firestore.FieldValue.serverTimestamp(),
            });
          });

          if (packCodeExists && packCodeRef) {
            const packCodeDates = parsedDates.filter((d) => d.usedCredit);
            if (packCodeDates.length > 0) {
              transaction.update(packCodeRef, {
                remainingCredits: admin.firestore.FieldValue.increment(
                  -packCodeDates.length,
                ),
                redeemedEventIds: admin.firestore.FieldValue.arrayUnion(
                  ...packCodeDates.map((d) => d.id),
                ),
              });
            }
          }

          if (!isGuest && Object.keys(profileDeductions).length > 0) {
            Object.entries(profileDeductions).forEach(([pid, courses]) => {
              Object.entries(courses).forEach(([cKey, amount]) => {
                if (pid === "main") {
                  userData.credits[cKey] =
                    (userData.credits[cKey] || 0) - amount;
                } else {
                  const linkedIndex = userData.linkedProfiles.findIndex(
                    (p) => p.id === pid,
                  );
                  if (linkedIndex !== -1) {
                    if (!userData.linkedProfiles[linkedIndex].credits)
                      userData.linkedProfiles[linkedIndex].credits = {};
                    userData.linkedProfiles[linkedIndex].credits[cKey] =
                      (userData.linkedProfiles[linkedIndex].credits[cKey] ||
                        0) - amount;
                  }
                }

                const historyRef = db.collection("credit_history").doc();
                transaction.set(historyRef, {
                  userId,
                  profileId: pid,
                  courseKey: cKey,
                  amount: -amount,
                  type: "booking",
                  createdAt: admin.firestore.FieldValue.serverTimestamp(),
                });
              });
            });
          }

          let giftCardsToSend = [];
          let userPacksToSend = [];
          let guestPacksToSend = [];

          let guestUsedCreditsTracker = {};
          parsedDates.forEach((d) => {
            if (d.usedCredit)
              guestUsedCreditsTracker[d.link] =
                (guestUsedCreditsTracker[d.link] || 0) + 1;
          });

          if (mode === "pack") {
            for (const sp of packsToProcess) {
              const link = sp.link;
              const pIdx = sp.packIdx;
              const targetProfileId = sp.profileId || "main";
              const cKey = getCleanCourseKey(link);
              const sData = settingsMap[link] || {};

              // Get the proper translated course name for the email
              const dynamicCourseName =
                sData[`name${lang === "en" ? "En" : "De"}`] ||
                sData.courseName ||
                cKey;

              let packSizeValue = parseInt(packSize || 0);
              if (isMultiPack) {
                if (pIdx === "single" || sp.isSingleEntry) {
                  packSizeValue = 1;
                } else {
                  packSizeValue = parseInt(
                    sData.packs?.[pIdx]?.size || sData.packSize || 0,
                  );
                }
              }

              const courseNetIncrease = packSizeValue;

              if (sp.isGift) {
                const code = sp.giftCode || generatePackCode();
                transaction.set(db.collection("pack_codes").doc(code), {
                  code: code,
                  courseKey: cKey,
                  remainingCredits: courseNetIncrease,
                  buyerEmail: email,
                  buyerName: finalName,
                  recipientName: sp.recipientName || "Someone",
                  createdAt: admin.firestore.FieldValue.serverTimestamp(),
                  redeemedEventIds: parsedDates
                    .filter((d) => d.link === link && d.usedCredit)
                    .map((d) => d.id),
                });

                giftCardsToSend.push({
                  code: code,
                  courseKey: dynamicCourseName,
                  packSize: courseNetIncrease,
                  recipientName: sp.recipientName || "Someone",
                });
              } else if (!isGuest) {
                let recipientName = finalName;

                if (targetProfileId === "main") {
                  userData.credits[cKey] =
                    (userData.credits[cKey] || 0) + courseNetIncrease;
                } else {
                  const linkedIndex = userData.linkedProfiles.findIndex(
                    (p) => p.id === targetProfileId,
                  );
                  if (linkedIndex !== -1) {
                    if (!userData.linkedProfiles[linkedIndex].credits)
                      userData.linkedProfiles[linkedIndex].credits = {};
                    userData.linkedProfiles[linkedIndex].credits[cKey] =
                      (userData.linkedProfiles[linkedIndex].credits[cKey] ||
                        0) + courseNetIncrease;
                    // Grab the sub-user's actual name for the email!
                    recipientName =
                      userData.linkedProfiles[linkedIndex].firstName;
                  }
                }

                const historyRef = db.collection("credit_history").doc();
                transaction.set(historyRef, {
                  userId,
                  profileId: targetProfileId,
                  courseKey: cKey,
                  amount: courseNetIncrease,
                  type: "purchase",
                  createdAt: admin.firestore.FieldValue.serverTimestamp(),
                });

                // Queue the specific email to be sent
                if (courseNetIncrease > 0) {
                  userPacksToSend.push({
                    name: recipientName,
                    courseKey: dynamicCourseName,
                    packSize: packSizeValue,
                    netIncrease: courseNetIncrease,
                  });
                }
              } else if (courseNetIncrease > 0) {
                const availableToSubtract = Math.min(
                  courseNetIncrease,
                  guestUsedCreditsTracker[link] || 0,
                );
                guestUsedCreditsTracker[link] =
                  (guestUsedCreditsTracker[link] || 0) - availableToSubtract;
                const guestNet = courseNetIncrease - availableToSubtract;

                const generatedCode = generatePackCode();
                transaction.set(
                  db.collection("pack_codes").doc(generatedCode),
                  {
                    code: generatedCode,
                    courseKey: cKey,
                    remainingCredits: guestNet,
                    buyerEmail: email,
                    buyerName: guestName,
                    createdAt: admin.firestore.FieldValue.serverTimestamp(),
                    redeemedEventIds: parsedDates
                      .filter((d) => d.link === link && d.usedCredit)
                      .map((d) => d.id),
                  },
                );

                // Queue the specific guest email
                guestPacksToSend.push({
                  name: guestName,
                  courseKey: dynamicCourseName,
                  packSize: packSizeValue,
                  netIncrease: guestNet,
                  code: generatedCode,
                });
              }
            }
          }

          if (!isGuest && userRef) {
            transaction.update(userRef, {
              credits: userData.credits,
              linkedProfiles: userData.linkedProfiles,
            });
          }

          transaction.set(paymentCheckRef, {
            processedAt: admin.firestore.FieldValue.serverTimestamp(),
            userId,
          });

          emailData = {
            email,
            finalName,
            coursePath,
            parsedDates,
            lang,
            isGuest,
            origin,
            userData,
            giftCards: giftCardsToSend,
            userPacks: userPacksToSend,
            guestPacks: guestPacksToSend,
          };
        });

        // 3. SEND ALL QUEUED EMAILS
        if (emailData) {
          // Send Gift Cards
          if (emailData.giftCards && emailData.giftCards.length > 0) {
            for (const gc of emailData.giftCards) {
              await sendGiftCardEmail(
                null,
                emailData.email,
                emailData.finalName,
                gc.courseKey,
                gc.packSize,
                gc.code,
                gc.recipientName,
                emailData.lang,
              );
            }
          }

          // Send User Pack Receipts
          if (emailData.userPacks && emailData.userPacks.length > 0) {
            for (const up of emailData.userPacks) {
              await sendUserPackEmail(
                null,
                emailData.email,
                up.name,
                up.courseKey,
                up.packSize,
                up.netIncrease,
                emailData.lang,
              );
            }
          }

          // Send Guest Pack Codes
          if (emailData.guestPacks && emailData.guestPacks.length > 0) {
            for (const gp of emailData.guestPacks) {
              await sendGuestPackCodeEmail(
                null,
                emailData.email,
                gp.name,
                gp.courseKey,
                gp.packSize,
                gp.netIncrease,
                gp.code,
                emailData.lang,
                emailData.origin,
              );
            }
          }

          // Send Booking Confirmation (No longer mutually exclusive!)
          if (emailData.parsedDates.length > 0) {
            await sendBookingEmail(
              null,
              emailData.email,
              emailData.finalName,
              emailData.coursePath,
              emailData.parsedDates,
              emailData.lang,
              emailData.isGuest,
              emailData.origin,
              emailData.userData,
            );
          }
        }
      } catch (e) {
        logger.error("Webhook logic failed", e);
        return res.status(500).send("Webhook processing failed");
      }
    }
    res.json({ received: true });
  },
);

// ============================================================================
// 3. ADMIN & USER ACTIONS
// ============================================================================

exports.deleteUserAccount = onCall({ cors: true }, async (request) => {
  await assertFullAdmin(request);

  const targetUid = request.data.uid;

  try {
    // 2. Delete the user from Firebase Authentication
    await admin.auth().deleteUser(targetUid);

    // 3. Delete the user's data from Firestore
    await db.collection("users").doc(targetUid).delete();

    return { success: true, message: "User completely deleted." };
  } catch (error) {
    logger.error("Error deleting user:", error);
    throw new HttpsError("internal", "Failed to delete user.");
  }
});

exports.bookWithCredits = onCall({ cors: true }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Login required.");
  try {
    const { coursePath, selectedDates, currentLang, baseUrl } = request.data;
    const origin = baseUrl || "https://sinneskueche.ch";
    const courseKey = getCleanCourseKey(coursePath);
    const userRef = db.collection("users").doc(request.auth.uid);
    const email = request.auth.token.email;

    const result = await db.runTransaction(async (transaction) => {
      const userSnap = await transaction.get(userRef);
      const userData = userSnap.data() || {};
      const firstName = userData.firstName || "Customer";

      if (!userData.credits) userData.credits = {};
      if (!userData.linkedProfiles) userData.linkedProfiles = [];

      // 1. Calculate deductions per profile AND per course (supports sub-courses)
      const profileDeductions = {};
      selectedDates.forEach((d) => {
        const pid = d.profileId || "main";
        const cKey = getCleanCourseKey(d.link || coursePath);
        if (!profileDeductions[pid]) profileDeductions[pid] = {};
        profileDeductions[pid][cKey] = (profileDeductions[pid][cKey] || 0) + 1;
      });

      // 2. Verify sufficient credits BEFORE creating any bookings
      Object.entries(profileDeductions).forEach(([pid, courses]) => {
        Object.entries(courses).forEach(([cKey, amount]) => {
          if (pid === "main") {
            const currentBal = userData.credits[cKey] || 0;
            if (currentBal < amount) {
              throw new HttpsError(
                "failed-precondition",
                `Insufficient credits for ${cKey}.`,
              );
            }
            userData.credits[cKey] = currentBal - amount;
          } else {
            const linkedIndex = userData.linkedProfiles.findIndex(
              (p) => p.id === pid,
            );
            if (linkedIndex === -1) {
              throw new HttpsError("not-found", "Linked profile not found.");
            }
            if (!userData.linkedProfiles[linkedIndex].credits) {
              userData.linkedProfiles[linkedIndex].credits = {};
            }
            const currentBal =
              userData.linkedProfiles[linkedIndex].credits[cKey] || 0;
            if (currentBal < amount) {
              throw new HttpsError(
                "failed-precondition",
                `Insufficient credits for ${cKey}.`,
              );
            }
            userData.linkedProfiles[linkedIndex].credits[cKey] =
              currentBal - amount;
          }

          const historyRef = db.collection("credit_history").doc();
          transaction.set(historyRef, {
            userId: request.auth.uid,
            profileId: pid,
            courseKey: cKey,
            amount: -amount,
            type: "booking",
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
          });
        });
      });

      // 3. Create bookings
      selectedDates.forEach((d) => {
        const pid = d.profileId || "main";
        transaction.set(db.collection("bookings").doc(), {
          userId: request.auth.uid,
          eventId: d.id,
          date: d.date,
          attendeeName: d.attendeeName || "Customer",
          profileId: pid,
          coursePath: d.link || coursePath,
          selectedAddons: d.selectedAddons || [],
          status: "confirmed",
          lang: currentLang || "en",
          usedCredit: true,
          timestamp: admin.firestore.FieldValue.serverTimestamp(),
        });
      });

      transaction.update(userRef, {
        credits: userData.credits,
        linkedProfiles: userData.linkedProfiles,
      });

      return { firstName, userData };
    });

    await sendBookingEmail(
      null,
      email,
      result.firstName,
      coursePath,
      selectedDates,
      currentLang || "en",
      false,
      origin,
      result.userData,
    );
    return { success: true };
  } catch (error) {
    logger.error("bookWithCredits failed", error);
    throw new HttpsError("internal", error.message);
  }
});

exports.redeemPackCode = onCall({ cors: true }, async (request) => {
  try {
    const {
      coursePath,
      selectedDates,
      packCode,
      guestInfo,
      currentLang,
      baseUrl,
    } = request.data;
    const origin = baseUrl || "https://sinneskueche.ch";
    const courseKey = getCleanCourseKey(coursePath);
    const codeRef = db.collection("pack_codes").doc(packCode);

    await db.runTransaction(async (t) => {
      const snap = await t.get(codeRef);
      if (!snap.exists) throw new HttpsError("not-found", "Invalid code.");

      const codeData = snap.data();
      if ((codeData.remainingCredits || 0) < selectedDates.length) {
        throw new HttpsError(
          "failed-precondition",
          "Not enough credits remaining on this code.",
        );
      }
      if (codeData.courseKey && codeData.courseKey !== courseKey) {
        throw new HttpsError(
          "failed-precondition",
          "This code is not valid for this course.",
        );
      }

      const updates = {
        remainingCredits: admin.firestore.FieldValue.increment(
          -selectedDates.length,
        ),
      };
      if (selectedDates.length > 0) {
        updates.redeemedEventIds = admin.firestore.FieldValue.arrayUnion(
          ...selectedDates.map((d) => d.id),
        );
      }
      t.update(codeRef, updates);

      selectedDates.forEach((d) => {
        t.set(db.collection("bookings").doc(), {
          userId: "GUEST_USER",
          guestName: `${guestInfo.firstName} ${guestInfo.lastName}`,
          guestEmail: guestInfo.email,
          guestPreferredLanguage:
            guestInfo.preferredLanguage || currentLang || "en",
          eventId: d.id,
          date: d.date,
          attendeeName: d.attendeeName || "Customer",
          coursePath,
          selectedAddons: d.selectedAddons || [],
          status: "confirmed",
          lang: currentLang || "en",
          usedCredit: true, // Save the flag
          timestamp: admin.firestore.FieldValue.serverTimestamp(),
        });
      });
    });

    await sendBookingEmail(
      null,
      guestInfo.email,
      guestInfo.firstName,
      coursePath,
      selectedDates,
      currentLang || "en",
      true,
      origin,
      null,
    );
    return { success: true };
  } catch (error) {
    logger.error("redeemPackCode failed", error);
    throw new HttpsError("internal", error.message);
  }
});

exports.cancelBooking = onCall({ cors: true }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Login required.");
  try {
    const { bookingId } = request.data;
    const bRef = db.collection("bookings").doc(bookingId);

    return db.runTransaction(async (t) => {
      const snap = await t.get(bRef);
      if (!snap.exists || snap.data().userId !== request.auth.uid)
        throw new HttpsError("permission-denied", "Unauthorized.");

      const bookingData = snap.data();
      const courseKey = getCleanCourseKey(bookingData.coursePath);
      const pid = bookingData.profileId || "main";

      const userRef = db.collection("users").doc(request.auth.uid);
      const userSnap = await t.get(userRef);
      const userData = userSnap.data();

      if (!userData.credits) userData.credits = {};
      if (!userData.linkedProfiles) userData.linkedProfiles = [];

      if (pid === "main") {
        userData.credits[courseKey] = (userData.credits[courseKey] || 0) + 1;
      } else {
        const linkedIndex = userData.linkedProfiles.findIndex(
          (p) => p.id === pid,
        );
        if (linkedIndex !== -1) {
          if (!userData.linkedProfiles[linkedIndex].credits)
            userData.linkedProfiles[linkedIndex].credits = {};
          userData.linkedProfiles[linkedIndex].credits[courseKey] =
            (userData.linkedProfiles[linkedIndex].credits[courseKey] || 0) + 1;
        }
      }

      t.update(userRef, {
        credits: userData.credits,
        linkedProfiles: userData.linkedProfiles,
      });

      const historyRef = db.collection("credit_history").doc();
      t.set(historyRef, {
        userId: request.auth.uid,
        profileId: pid,
        courseKey,
        amount: 1,
        type: "refund",
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      t.delete(bRef);
      return { success: true };
    });
  } catch (error) {
    logger.error("cancelBooking failed", error);
    throw new HttpsError("internal", error.message);
  }
});

exports.cancelBookings = onCall({ cors: true }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Login required.");
  try {
    const { bookingIds } = request.data;
    if (!Array.isArray(bookingIds) || bookingIds.length === 0)
      throw new HttpsError("invalid-argument", "No bookings provided.");

    return db.runTransaction(async (t) => {
      // 1. Perform ALL Reads first
      const userRef = db.collection("users").doc(request.auth.uid);
      const userSnap = await t.get(userRef);
      const userData = userSnap.data();

      // Get all booking snapshots at once
      const bRefs = bookingIds.map((id) => db.collection("bookings").doc(id));
      const bSnaps = await Promise.all(bRefs.map((ref) => t.get(ref)));

      if (!userData.credits) userData.credits = {};
      if (!userData.linkedProfiles) userData.linkedProfiles = [];

      const profileRefundsByCourse = {}; // Structure: { profileId: { courseKey: amount } }

      // 2. Validate and Calculate
      bSnaps.forEach((snap, idx) => {
        if (!snap.exists || snap.data().userId !== request.auth.uid) {
          throw new HttpsError(
            "permission-denied",
            "Unauthorized or booking not found.",
          );
        }
        const bData = snap.data();
        const courseKey = getCleanCourseKey(bData.coursePath);
        const pid = bData.profileId || "main";

        if (!profileRefundsByCourse[pid]) profileRefundsByCourse[pid] = {};
        profileRefundsByCourse[pid][courseKey] =
          (profileRefundsByCourse[pid][courseKey] || 0) + 1;
      });

      // 3. Execute ALL Writes
      // Delete the bookings
      bRefs.forEach((ref) => t.delete(ref));

      // Apply refunds to user document and log history
      Object.entries(profileRefundsByCourse).forEach(([pid, courseRefunds]) => {
        Object.entries(courseRefunds).forEach(([cKey, amount]) => {
          const linkedIndex =
            pid !== "main"
              ? userData.linkedProfiles.findIndex((p) => p.id === pid)
              : -1;

          // Refund to linked profile if found; otherwise fallback to main account (e.g. "main" or "guest" tickets)
          const resolvedProfileId = linkedIndex !== -1 ? pid : "main";

          if (resolvedProfileId === "main") {
            userData.credits[cKey] = (userData.credits[cKey] || 0) + amount;
          } else {
            if (!userData.linkedProfiles[linkedIndex].credits)
              userData.linkedProfiles[linkedIndex].credits = {};
            userData.linkedProfiles[linkedIndex].credits[cKey] =
              (userData.linkedProfiles[linkedIndex].credits[cKey] || 0) +
              amount;
          }

          const historyRef = db.collection("credit_history").doc();
          t.set(historyRef, {
            userId: request.auth.uid,
            profileId: resolvedProfileId,
            courseKey: cKey,
            amount: amount,
            type: "refund",
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
          });
        });
      });

      t.update(userRef, {
        credits: userData.credits,
        linkedProfiles: userData.linkedProfiles,
      });

      return { success: true };
    });
  } catch (error) {
    logger.error("cancelBookings failed", error);
    throw new HttpsError("internal", error.message);
  }
});

exports.adminCancelEvent = onCall({ cors: true }, async (request) => {
  if (!request.auth)
    throw new HttpsError("unauthenticated", "Must be logged in.");

  try {
    const { eventId, currentLang, baseUrl } = request.data;
    const lang = currentLang || "en";
    const origin = baseUrl || "https://sinneskueche.ch";

    // 1. Fetch course settings for addon prices outside the transaction
    const eventRef = db.collection("events").doc(eventId);
    const eventSnap = await eventRef.get();
    if (!eventSnap.exists) throw new HttpsError("not-found", "Event not found");
    const eventData = eventSnap.data();

    await assertCourseAdmin(request, eventData.link || "");
    const courseId = (eventData.link || "").replace(/\//g, "");

    const settingsSnap = await db
      .collection("course_settings")
      .doc(courseId)
      .get();
    const settingsData = settingsSnap.exists ? settingsSnap.data() : {};
    const specialEvents = settingsData.specialEvents || [];
    const dynamicCourseName =
      settingsData[`name${lang === "en" ? "En" : "De"}`] ||
      settingsData.courseName ||
      getCleanCourseKey(eventData.link || "");

    const bookingsSnap = await db
      .collection("bookings")
      .where("eventId", "==", eventId)
      .get();

    // 2. Resolve every booking to its specific recipient and calculate add-on costs
    const individualCancellations = [];
    const userCache = {};

    for (const bDoc of bookingsSnap.docs) {
      const bData = bDoc.data();
      const userId = bData.userId;

      if (userId !== "GUEST_USER" && !userCache[userId]) {
        const uSnap = await db.collection("users").doc(userId).get();
        if (uSnap.exists) userCache[userId] = uSnap.data();
      }

      const { email, name } = getAttendeeRecipient(bData, userCache[userId]);

      let addonRefundValue = 0;
      if (bData.selectedAddons && bData.selectedAddons.length > 0) {
        bData.selectedAddons.forEach((addonItem) => {
          const aid = typeof addonItem === "string" ? addonItem : addonItem.id;
          const def = specialEvents.find((se) => String(se.id) === String(aid));
          if (def && def.price && parseFloat(def.price) > 0) {
            if (!(bData.usedCredit && def.freeWithPack)) {
              addonRefundValue += parseFloat(def.price);
            }
          }
        });
      }

      individualCancellations.push({
        bookingRef: bDoc.ref,
        userId: bData.userId,
        profileId: bData.profileId || "main",
        isGuest: bData.userId === "GUEST_USER",
        email,
        name,
        guestEmail: bData.guestEmail,
        guestName: bData.guestName,
        addonRefundValue,
      });
    }

    const emailsToSend = [];

    // 3. Process Refunds and Deletions
    await db.runTransaction(async (transaction) => {
      const courseKey = getCleanCourseKey(eventData.link || "");

      // CRITICAL FIX: Perform all reads first!
      // Collect all unique user references that we need to update
      const uniqueUserRefs = {};
      individualCancellations.forEach((item) => {
        if (!item.isGuest) {
          uniqueUserRefs[item.userId] = db.collection("users").doc(item.userId);
        }
      });

      // Read all user documents concurrently
      const userSnaps = {};
      await Promise.all(
        Object.entries(uniqueUserRefs).map(async ([uid, ref]) => {
          userSnaps[uid] = await transaction.get(ref);
        }),
      );

      // Now we can safely execute writes
      for (const item of individualCancellations) {
        let addonPromoCode = null;
        if (item.addonRefundValue > 0) {
          addonPromoCode = "REF-" + generatePackCode();
          transaction.set(db.collection("promo_codes").doc(addonPromoCode), {
            code: addonPromoCode,
            discountType: "amount",
            discountValue: item.addonRefundValue,
            applyTo: "both",
            coursePath: "all",
            limitType: "uses",
            maxUses: 1,
            timesUsed: 0,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            createdByRole: "system",
            buyerEmail: item.email,
            description: `Add-on Refund: ${item.name}`,
          });
        }

        if (item.isGuest) {
          const newCode = generatePackCode();
          transaction.set(db.collection("pack_codes").doc(newCode), {
            code: newCode,
            courseKey,
            remainingCredits: 1,
            buyerEmail: item.email,
            buyerName: item.name,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
          });

          emailsToSend.push({
            email: item.email,
            name: item.name,
            courseKey: dynamicCourseName,
            date: eventData.date,
            code: newCode,
            addonRefundValue: item.addonRefundValue,
            addonPromoCode: addonPromoCode,
          });
        } else {
          // Use the pre-read snapshot
          const userSnap = userSnaps[item.userId];
          const userData = userSnap.data();
          const userRef = uniqueUserRefs[item.userId];

          if (item.profileId === "main") {
            const currentCredits = userData.credits?.[courseKey] || 0;
            // Note: Since we are reading once and writing multiple times in a loop,
            // we must mutate the local object so subsequent loops for the same user see the update.
            if (!userData.credits) userData.credits = {};
            userData.credits[courseKey] = currentCredits + 1;

            transaction.update(userRef, {
              [`credits.${courseKey}`]: userData.credits[courseKey],
            });
          } else {
            const updatedLinked = (userData.linkedProfiles || []).map((p) => {
              if (p.id === item.profileId) {
                const credits = p.credits || {};
                credits[courseKey] = (credits[courseKey] || 0) + 1;
                return { ...p, credits };
              }
              return p;
            });
            userData.linkedProfiles = updatedLinked; // mutate local state
            transaction.update(userRef, { linkedProfiles: updatedLinked });
          }

          const historyRef = db.collection("credit_history").doc();
          transaction.set(historyRef, {
            userId: item.userId,
            profileId: item.profileId,
            courseKey,
            amount: 1,
            type: "refund",
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
          });

          emailsToSend.push({
            email: item.email,
            name: item.name,
            courseKey: dynamicCourseName,
            date: eventData.date,
            code: null,
            addonRefundValue: item.addonRefundValue,
            addonPromoCode: addonPromoCode,
          });
        }

        transaction.delete(item.bookingRef);
      }

      transaction.delete(eventRef);
    });

    // 4. Send Individual Emails
    const emailPromises = emailsToSend.map((e) =>
      sendCancellationEmail(
        null,
        e.email,
        e.name,
        e.courseKey,
        e.date,
        lang,
        e.code,
        1,
        origin,
        e.addonRefundValue,
        e.addonPromoCode,
      ),
    );
    await Promise.all(emailPromises);

    return { success: true };
  } catch (error) {
    logger.error("adminCancelEvent failed", error);
    throw new HttpsError("internal", error.message);
  }
});

// ============================================================================
// 4. AUTOMATED COURSE REMINDERS
// ============================================================================
exports.sendCourseReminders = onSchedule("0 8 * * *", async (event) => {
  const today = new Date();
  const remindersSnap = await db.collection("course_reminders").get();
  if (remindersSnap.empty) return;

  const reminderConfigs = {};
  remindersSnap.forEach((doc) => {
    reminderConfigs[doc.id] = doc.data();
  });

  for (const courseId in reminderConfigs) {
    const config = reminderConfigs[courseId];
    const daysBefore = config.daysBefore || 3;
    const targetDate = new Date();
    targetDate.setDate(today.getDate() + daysBefore);
    const targetDateStr = targetDate.toISOString().split("T")[0];

    const bookingsSnap = await db
      .collection("bookings")
      .where("coursePath", "in", [`/${courseId}`, courseId])
      .where("date", "==", targetDateStr)
      .where("status", "==", "confirmed")
      .get();

    if (bookingsSnap.empty) continue;

    // NEW: Fetch course settings so we can display the actual names of the Extras
    const settingsSnap = await db
      .collection("course_settings")
      .doc(courseId)
      .get();
    const specialEvents = settingsSnap.exists
      ? settingsSnap.data().specialEvents || []
      : [];

    for (const bDoc of bookingsSnap.docs) {
      const booking = bDoc.data();
      if (booking.reminderSent) continue;

      let userData = null;
      if (booking.userId !== "GUEST_USER") {
        const uSnap = await db.collection("users").doc(booking.userId).get();
        if (uSnap.exists) userData = uSnap.data();
      }

      const { email, name } = getAttendeeRecipient(booking, userData);

      let isFirstTimer = booking.userId === "GUEST_USER";
      if (userData) {
        const pid = booking.profileId || "main";
        const prevBookings = await db
          .collection("bookings")
          .where("userId", "==", booking.userId)
          .where("profileId", "==", pid)
          .where("coursePath", "==", booking.coursePath)
          .limit(2)
          .get();
        isFirstTimer = prevBookings.size <= 1;
      }

      const lang = booking.lang || "en";
      const template = config[lang] ||
        config["en"] || {
          subject: "Reminder",
          text: "You have a class coming up.",
        };

      let courseTime = "";
      const evSnap = await db.collection("events").doc(booking.eventId).get();
      if (evSnap.exists) courseTime = evSnap.data().time || "";

      const sData = settingsSnap.exists ? settingsSnap.data() : {};
      const dynamicCourseName =
        sData[`name${lang === "en" ? "En" : "De"}`] ||
        sData.courseName ||
        getCleanCourseKey(booking.coursePath);

      const replacements = {
        "{userName}": name,
        "{courseName}": dynamicCourseName,
        "{courseDate}": formatDate(booking.date),
        "{courseTime}": courseTime,
      };

      const subject = replaceVars(template.subject || "", replacements);

      // HELPER: Replaces variables AND safely converts line breaks to HTML breaks for emails
      const safeFormat = (text) =>
        replaceVars(text || "", replacements).replace(/\n/g, "<br/>");

      // BUILD HTML EMAIL (Mirroring the Admin Preview exactly)
      let htmlBody = `<div style="font-family: Arial, sans-serif; color: #1c0700; max-width: 600px; margin: 0 auto; background-color: #fffce3; padding: 30px; border-radius: 12px; border: 1px solid #caaff3;">`;
      htmlBody += `<p style="margin-bottom: 20px; line-height: 1.6;">${safeFormat(template.text)}</p>`;

      if (isFirstTimer && template.firstTimerText) {
        const ftLabel =
          lang === "de" ? "Info für Neukunden" : "First Timer Info";
        htmlBody += `<div style="margin-top: 20px; padding: 15px; background-color: rgba(202, 175, 243, 0.2); border-radius: 8px; border: 1px solid #caaff3;">`;
        htmlBody += `<p style="margin: 0; font-size: 0.9em; line-height: 1.6;"><strong>${ftLabel}:</strong><br/><br/>${safeFormat(template.firstTimerText)}</p></div>`;
      }

      if (booking.selectedAddons && Array.isArray(booking.selectedAddons)) {
        const addonTexts = template.addonTexts || {};
        booking.selectedAddons.forEach((addonItem) => {
          const aid = typeof addonItem === "object" ? addonItem.id : addonItem;
          const aTime = typeof addonItem === "object" ? addonItem.time : "";

          if (addonTexts[aid]) {
            let addonText = addonTexts[aid].replace(/{addonTime}/g, aTime);

            // Get the specific name of the extra
            const def = specialEvents.find(
              (se) => String(se.id) === String(aid),
            );
            const addonName = def
              ? lang === "de"
                ? def.nameDe
                : def.nameEn
              : aid;

            htmlBody += `<div style="margin-top: 15px; padding: 15px; background-color: rgba(78, 95, 40, 0.1); border-radius: 8px; border: 1px dashed #4e5f28;">`;
            htmlBody += `<p style="margin: 0; font-size: 0.9em; line-height: 1.6;"><strong>Extra: ${addonName}</strong><br/><br/>${safeFormat(addonText)}</p></div>`;
          }
        });
      }

      htmlBody += `</div>`;

      await db.collection("mail").add({
        to: email,
        message: {
          subject,
          html: htmlBody,
        },
      });
      await bDoc.ref.update({ reminderSent: true });
    }
  }
});

// ============================================================================
// 5. MISC TRIGGERS & INSTRUCTOR ACTIONS
// ============================================================================
exports.onRentRequestCreate = onDocumentCreated(
  "rent_requests/{requestId}",
  async (event) => {
    const snap = event.data;
    if (!snap) return;
    const data = snap.data();

    // 1. Fetch Admin Notification Email from settings
    const settingsSnap = await db
      .collection("settings")
      .doc("admin_config")
      .get();
    const adminEmail = settingsSnap.exists
      ? settingsSnap.data().adminEmail
      : null;

    if (!adminEmail) {
      logger.error("No admin email configured for rental notifications.");
      return;
    }

    // 2. Format Dates (Handling both single date and range)
    const formatDate = (d) => (d ? d.split("-").reverse().join(".") : "");
    const dateDisplay = data.endDate
      ? `${formatDate(data.startDate)} — ${formatDate(data.endDate)}`
      : formatDate(data.startDate || data.date);

    // 3. Professional HTML Body
    const htmlBody = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #fffce3; padding: 30px; border-radius: 12px; color: #1c0700; border: 1px solid #caaff3;">
        <h2 style="color: #4e5f28; margin-top: 0; text-transform: lowercase; font-family: 'Harmond', sans-serif;">new rental request</h2>
        <p style="font-size: 16px;">You received a new inquiry to rent the Atelier for <strong>${dateDisplay}</strong>.</p>
        
        <div style="background-color: rgba(202, 175, 243, 0.1); padding: 20px; border-radius: 12px; margin: 20px 0; border: 1px dashed #caaff3;">
          <h3 style="font-size: 14px; color: #9960a8; margin-top: 0; text-transform: uppercase; letter-spacing: 1px;">Inquiry Details</h3>
          <p style="margin: 5px 0;"><strong>Name:</strong> ${escapeHtml(data.name)}</p>
          <p style="margin: 5px 0;"><strong>Email:</strong> <a href="mailto:${escapeHtml(data.email)}" style="color: #9960a8; text-decoration: none;">${escapeHtml(data.email)}</a></p>
          <p style="margin: 5px 0;"><strong>Phone:</strong> ${escapeHtml(data.phone || "N/A")}</p>
          <p style="margin: 15px 0 5px 0;"><strong>Message:</strong></p>
          <div style="font-style: italic; opacity: 0.8; padding-left: 10px; border-left: 2px solid #caaff3;">"${escapeHtml(data.message)}"</div>
        </div>

        <div style="margin-top: 30px; text-align: center;">
          <a href="https://sinneskueche.ch/admin-sinneskueche?tab=rentals" style="display: inline-block; padding: 14px 28px; background-color: #9960a8; color: #fffce3; text-decoration: none; border-radius: 100px; font-weight: bold; font-size: 14px;">Review in Admin Panel</a>
        </div>
        
        <p style="margin-top: 30px; font-size: 12px; opacity: 0.5; text-align: center;">Atelier Sinnesküche Rental System</p>
      </div>
    `;

    // 4. Send the Mail
    await db.collection("mail").add({
      to: adminEmail,
      message: {
        subject: `Rental Request: ${data.name} (${dateDisplay})`,
        html: htmlBody,
      },
    });
  },
);

exports.requestAvailabilities = onCall({ cors: true }, async (request) => {
  try {
    const { courseId, instructors, baseUrl } = request.data;
    await assertCourseAdmin(request, courseId || "");

    const sSnap = await db
      .collection("course_settings")
      .doc(courseId.replace(/\//g, ""))
      .get();
    const sData = sSnap.exists ? sSnap.data() : {};
    // Default to English or CourseName for instructor notifications
    const courseKey =
      sData.nameEn || sData.courseName || getCleanCourseKey(courseId);

    // Dynamically uses the sender's origin (localhost or live)
    const origin = baseUrl || "https://sinneskueche.ch";

    for (const uid of instructors) {
      const userSnap = await db.collection("users").doc(uid).get();
      if (!userSnap.exists) continue;
      const { email, firstName } = userSnap.data();

      const template = await getTemplate(null, "instructor_availability", "en");
      const replacements = {
        "{firstName}": firstName || "Instructor",
        "{courseKey}": courseKey,
        "{adminUrl}": `${origin}/availability?course=${courseId.replace(/\//g, "")}`,
      };

      await db.collection("mail").add({
        to: email,
        message: {
          subject: replaceVars(template.subject, replacements),
          html: replaceVars(template.body, replacements),
        },
      });
    }
    return { success: true };
  } catch (error) {
    logger.error("requestAvailabilities failed", error);
    throw new HttpsError("internal", error.message);
  }
});

// --- NEW HELPER: Generates an .ics calendar string for an instructor's shifts ---
const generateInstructorICS = (scheduleList, courseName) => {
  let ics =
    "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Atelier Sinneskueche//Instructor Schedule//EN\r\nCALSCALE:GREGORIAN\r\nMETHOD:PUBLISH\r\n";

  scheduleList.forEach((s) => {
    const dateStr = s.date.replace(/-/g, ""); // Convert YYYY-MM-DD to YYYYMMDD
    let startTimeStr = "000000";
    let endTimeStr = "235959";
    let isAllDay = true;

    // Parse the time string (e.g., "14:00-16:00" -> "140000" and "160000")
    if (s.time) {
      const times = s.time.split("-");
      if (times.length > 0 && times[0].trim()) {
        const startParts = times[0].trim().split(":");
        startTimeStr =
          (startParts[0] || "00").padStart(2, "0") +
          (startParts[1] || "00").padStart(2, "0") +
          "00";
        isAllDay = false;
      }
      if (times.length > 1 && times[1].trim()) {
        const endParts = times[1].trim().split(":");
        endTimeStr =
          (endParts[0] || "00").padStart(2, "0") +
          (endParts[1] || "00").padStart(2, "0") +
          "00";
      } else if (!isAllDay) {
        // If there's a start time but no end time, default to 2 hours later
        const startHour = parseInt(startTimeStr.substring(0, 2), 10);
        endTimeStr =
          String((startHour + 2) % 24).padStart(2, "0") +
          startTimeStr.substring(2);
      }
    }

    const dtStamp =
      new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
    const uid = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}@sinneskueche.ch`;

    ics += "BEGIN:VEVENT\r\n";
    ics += `UID:${uid}\r\n`;
    ics += `DTSTAMP:${dtStamp}\r\n`;

    if (isAllDay) {
      ics += `DTSTART;VALUE=DATE:${dateStr}\r\n`;
    } else {
      // Floating local time (adopts the user's local timezone automatically)
      ics += `DTSTART:${dateStr}T${startTimeStr}\r\n`;
      ics += `DTEND:${dateStr}T${endTimeStr}\r\n`;
    }

    ics += `SUMMARY:Teaching: ${courseName}\r\n`;

    // Format description with escaped newlines
    let desc = `Course: ${courseName}\\nCo-Instructors: ${s.coInstructor}`;
    if (s.addon) {
      desc += `\\nAdd-on: ${s.addon}`;
    }
    ics += `DESCRIPTION:${desc}\r\n`;
    ics += "LOCATION:Sägestrasse 11\\, 8952 Schlieren\r\n";
    ics += "END:VEVENT\r\n";
  });

  ics += "END:VCALENDAR\r\n";
  return ics;
};

exports.sendFinalSchedules = onCall({ cors: true }, async (request) => {
  try {
    const { courseId, assignments, specialAssignments, baseUrl } = request.data;
    await assertCourseAdmin(request, courseId || "");
    const origin = baseUrl || "https://sinneskueche.ch";

    const sSnap = await db
      .collection("course_settings")
      .doc(courseId.replace(/\//g, ""))
      .get();
    const sData = sSnap.exists ? sSnap.data() : {};
    const courseKey =
      sData.nameEn || sData.courseName || getCleanCourseKey(courseId);

    const instructorSchedules = {};

    const allInstructorIds = [...new Set(Object.values(assignments).flat())];
    const nameMap = {};

    await Promise.all(
      allInstructorIds.map(async (uid) => {
        const snap = await db.collection("users").doc(uid).get();
        if (snap.exists) {
          const userData = snap.data();
          nameMap[uid] =
            `${userData.firstName} ${userData.lastName || ""}`.trim();
        }
      }),
    );

    let definedAddons = [];
    const settingsSnap = await db
      .collection("course_settings")
      .doc(courseId.replace(/\//g, ""))
      .get();
    if (settingsSnap.exists) {
      definedAddons = settingsSnap.data().specialEvents || [];
    }

    for (const eventId in assignments) {
      const uids = assignments[eventId];
      const eventSnap = await db.collection("events").doc(eventId).get();
      if (!eventSnap.exists) continue;
      const eventData = eventSnap.data();

      for (const uid of uids) {
        if (!instructorSchedules[uid]) instructorSchedules[uid] = [];

        const otherNames = uids
          .filter((id) => id !== uid)
          .map((id) => nameMap[id] || "Unknown");

        let addonText = "";
        const addonIds = Array.isArray(specialAssignments[eventId])
          ? specialAssignments[eventId]
          : [];

        if (addonIds.length > 0) {
          addonText = addonIds
            .map((id) => {
              const found = definedAddons.find((a) => a.id === id);
              return found ? found.nameEn : "";
            })
            .filter((n) => n !== "")
            .join(", ");
        }

        instructorSchedules[uid].push({
          date: eventData.date,
          time: eventData.time,
          coInstructor: otherNames.length > 0 ? otherNames.join(", ") : "Solo",
          addon: addonText,
        });
      }
    }

    for (const uid in instructorSchedules) {
      const userSnap = await db.collection("users").doc(uid).get();
      if (!userSnap.exists) continue;
      const { email, firstName } = userSnap.data();

      const listHtml = instructorSchedules[uid]
        .map(
          (s) => `
        <li style="margin-bottom: 15px; list-style: none; padding: 15px; background: #fff; border-radius: 8px; border: 1px solid #caaff3;">
          <strong style="color: #1c0700;">${formatDate(s.date)}</strong> | ${s.time || "No time set"}<br/>
          <span style="font-size: 13px; opacity: 0.7;">Working with: ${s.coInstructor}</span>
          ${s.addon ? `<br/><span style="font-size: 13px; color: #9960a8;"><strong>Add-on:</strong> ${s.addon}</span>` : ""}
        </li>`,
        )
        .join("");

      const template = await getTemplate(null, "instructor_schedule", "en");
      const replacements = {
        "{firstName}": firstName || "Instructor",
        "{courseKey}": courseKey,
        "{scheduleList}": listHtml,
        "{profileUrl}": `${origin}/profile`,
      };

      // Generate the .ics string and encode it to base64 for Nodemailer
      const icsString = generateInstructorICS(
        instructorSchedules[uid],
        courseKey,
      );
      const icsBase64 = Buffer.from(icsString, "utf8").toString("base64");
      const safeFileName = `Teaching_Schedule_${courseKey.replace(/[^a-zA-Z0-9]/g, "_")}.ics`;

      await db.collection("mail").add({
        to: email,
        message: {
          subject: replaceVars(template.subject, replacements),
          html: replaceVars(template.body, replacements),
          attachments: [
            {
              filename: safeFileName,
              content: icsBase64,
              encoding: "base64",
              contentType: "text/calendar",
            },
          ],
        },
      });
    }

    return { success: true };
  } catch (error) {
    logger.error("sendFinalSchedules failed", error);
    throw new HttpsError("internal", error.message);
  }
});

// ============================================================================
// 6. FIRING SCHEDULE & OBJECT TRACKING
// ============================================================================

//
// 1. Initial Registration Email
exports.registerFiringObject = onCall({ cors: true }, async (request) => {
  try {
    const { email, name, userCode, stage, imageUrl, currentLang, profileId } =
      request.data;
    if (!email || !stage || !imageUrl || !userCode)
      throw new HttpsError("invalid-argument", "Missing data.");

    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = userCode.trim().toUpperCase();

    const docRef = await db.collection("firings").add({
      email: cleanEmail,
      name: name || "Student",
      userCode: cleanCode,
      profileId: profileId || "main",
      stage,
      imageUrl,
      status: "pending",
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      lang: currentLang || "en",
    });

    const lang = currentLang || "en";
    const stageText =
      stage === "bisque"
        ? lang === "de"
          ? "Schrühbrand"
          : "Bisque"
        : lang === "de"
          ? "Glasurbrand"
          : "Glaze";

    // PASSING NAME AND IMAGE HERE
    await sendFiringEmail(cleanEmail, "firing_registered", lang, {
      "{stage}": stageText,
      "{userName}": name || "Student",
      "{imageUrl}": imageUrl,
    });
    return { success: true, id: docRef.id };
  } catch (error) {
    logger.error("registerFiringObject failed", error);
    throw new HttpsError("internal", error.message);
  }
});

// 2. Status Change Emails (Ready/Broken)
exports.updateFiringStatus = onCall({ cors: true }, async (request) => {
  if (!request.auth)
    throw new HttpsError("unauthenticated", "Must be logged in.");
  try {
    const { objectId, newStatus } = request.data;
    const docRef = db.collection("firings").doc(objectId);
    const snap = await docRef.get();

    if (!snap.exists) throw new HttpsError("not-found", "Object not found.");
    const data = snap.data();

    const isOwnerMarkingDone =
      newStatus === "done" &&
      data.email &&
      request.auth.token.email &&
      data.email.toLowerCase() === request.auth.token.email.toLowerCase();

    if (!isOwnerMarkingDone) {
      await assertCourseAdmin(request, "/pottery");
    }

    await docRef.update({
      status: newStatus,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      reminderSent: false,
    });

    const lang = data.lang || "en";
    // PASSING NAME AND IMAGE HERE
    const replacements = {
      "{userName}": data.name || "Student",
      "{imageUrl}": data.imageUrl || "",
    };

    if (newStatus === "bisque_ready") {
      await sendFiringEmail(
        data.email,
        "firing_bisque_ready",
        lang,
        replacements,
      );
    } else if (newStatus === "glaze_ready") {
      await sendFiringEmail(
        data.email,
        "firing_glaze_ready",
        lang,
        replacements,
      );
    } else if (newStatus === "broken") {
      await sendFiringEmail(data.email, "firing_broken", lang, replacements);
    }

    return { success: true };
  } catch (error) {
    logger.error("updateFiringStatus failed", error);
    throw new HttpsError("internal", error.message);
  }
});

// 3. Automated Daily Reminders
exports.sendFiringReminders = onSchedule("0 9 * * *", async (event) => {
  const today = new Date();
  const firingsSnap = await db
    .collection("firings")
    .where("status", "in", ["bisque_ready", "glaze_ready"])
    .where("reminderSent", "==", false)
    .get();

  for (const doc of firingsSnap.docs) {
    const data = doc.data();
    if (!data.updatedAt) continue;

    const diffDays = Math.ceil(
      Math.abs(today - data.updatedAt.toDate()) / (1000 * 60 * 60 * 24),
    );
    const lang = data.lang || "en";

    // PASSING NAME AND IMAGE HERE
    const replacements = {
      "{userName}": data.name || "Student",
      "{imageUrl}": data.imageUrl || "",
      "{weeksLeft}": "1",
    };

    if (data.status === "bisque_ready" && diffDays >= 49) {
      replacements["{action}"] = lang === "de" ? "zu glasieren" : "glaze it";
      await sendFiringEmail(data.email, "firing_reminder", lang, replacements);
      await doc.ref.update({ reminderSent: true });
    }

    if (data.status === "glaze_ready" && diffDays >= 21) {
      replacements["{action}"] = lang === "de" ? "abzuholen" : "pick it up";
      await sendFiringEmail(data.email, "firing_reminder", lang, replacements);
      await doc.ref.update({ reminderSent: true });
    }
  }
});

// Fetch objects for a specific code
exports.getStudentObjects = onCall({ cors: true }, async (request) => {
  const { userCode } = request.data;
  if (!userCode) throw new HttpsError("invalid-argument", "Code required.");

  const searchCode = userCode.trim().toUpperCase();

  const snap = await db
    .collection("firings")
    .where("userCode", "==", searchCode)
    .get();

  return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
});

// Move an existing bisque object to the glaze firing queue
exports.moveToGlazeStage = onCall({ cors: true }, async (request) => {
  const { objectId, currentLang } = request.data;
  const docRef = db.collection("firings").doc(objectId);
  const snap = await docRef.get();

  if (!snap.exists) throw new HttpsError("not-found", "Object not found.");
  const data = snap.data();

  await docRef.update({
    stage: "glaze",
    status: "pending", // Back to queue for the next fire
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    reminderSent: false,
  });

  const lang = currentLang || "en";
  await sendFiringEmail(data.email, "firing_registered", lang, {
    "{stage}": lang === "de" ? "Glasurbrand" : "Glaze",
    "{userName}": data.name || "Student", // <-- ADDED THIS
    "{imageUrl}": data.imageUrl || "", // <-- ADDED THIS
  });

  return { success: true };
});

// ============================================================================
// 7. CONTACT FORM
// ============================================================================

// Helper to prevent HTML/XSS injection in admin notification emails
const escapeHtml = (str) => {
  const map = {
    "&": "&" + "amp;",
    "<": "&" + "lt;",
    ">": "&" + "gt;",
    '"': "&" + "quot;",
    "'": "&" + "#039;",
  };
  return String(str || "").replace(/[&<>"']/g, (ch) => map[ch]);
};

exports.onContactMessageCreate = onDocumentCreated(
  "contact_messages/{messageId}",
  async (event) => {
    const snap = event.data;
    if (!snap) return;
    const data = snap.data();

    const cleanEmail = (data.email || "").trim().toLowerCase();

    // Server-side rate limit: Max 2 messages per email every 10 minutes
    const tenMinsAgo = admin.firestore.Timestamp.fromMillis(
      Date.now() - 10 * 60 * 1000,
    );
    const recentSnap = await db
      .collection("contact_messages")
      .where("email", "==", data.email)
      .where("createdAt", ">=", tenMinsAgo)
      .limit(3)
      .get();

    if (recentSnap.size > 2) {
      logger.warn(
        `Rate limit exceeded for contact email: ${cleanEmail}. Deleting spam.`,
      );
      await snap.ref.delete();
      return;
    }

    // Fetch the array of contact emails from the admin settings
    const settingsSnap = await db
      .collection("settings")
      .doc("admin_config")
      .get();
    const contactEmails = settingsSnap.exists
      ? settingsSnap.data().contactEmails || []
      : [];

    if (contactEmails.length === 0) return;

    const safeName = escapeHtml(data.name);
    const safeEmail = escapeHtml(data.email);
    const safeSubject = escapeHtml(data.subject);
    const safeMessage = escapeHtml(data.message);

    const htmlBody = `
      <div style="font-family: Arial; padding: 30px; background: #fffce3; border: 1px solid #caaff3; border-radius: 12px; color: #1c0700;">
        <h2 style="color: #9960a8; margin-top: 0;">New Contact Form Submission</h2>
        <p><strong>Name:</strong> ${safeName}</p>
        <p><strong>Email:</strong> ${safeEmail}</p>
        <p><strong>Subject:</strong> ${safeSubject}</p>
        <div style="background: rgba(28, 7, 0, 0.03); padding: 15px; border-radius: 8px; border: 1px dashed rgba(28, 7, 0, 0.1); margin-top: 20px; white-space: pre-wrap;">${safeMessage}</div>
      </div>
    `;

    const emailPromises = contactEmails.map((recipientEmail) => {
      return db.collection("mail").add({
        to: recipientEmail,
        replyTo: data.email,
        message: {
          subject: `Contact Form: ${String(data.subject || "").substring(0, 120)}`,
          html: htmlBody,
        },
      });
    });

    await Promise.all(emailPromises);
  },
);

exports.replyToContactMessage = onCall({ cors: true }, async (request) => {
  await assertFullAdmin(request);

  const { messageId, replyText } = request.data;
  const msgRef = db.collection("contact_messages").doc(messageId);
  const snap = await msgRef.get();

  if (!snap.exists) throw new HttpsError("not-found", "Message not found.");
  const data = snap.data();

  const htmlBody = `
    <div style="font-family: Arial; padding: 30px; background: #fffce3; border: 1px solid #caaff3; border-radius: 12px; color: #1c0700;">
      <h2 style="color: #9960a8; margin-top: 0;">Response from Atelier Sinnesküche</h2>
      <p>Hi ${escapeHtml(data.name)},</p>
      <div style="margin: 20px 0; line-height: 1.6; white-space: pre-wrap;">
        ${escapeHtml(replyText)}
      </div>
      <hr style="border: none; border-top: 1px dashed rgba(28, 7, 0, 0.1); margin: 30px 0;" />
      <p style="font-size: 12px; opacity: 0.6;">You wrote regarding: "${escapeHtml(data.subject)}"</p>
      <p style="font-size: 12px; opacity: 0.6; font-style: italic;">"${escapeHtml(data.message)}"</p>
      <br/><p>Herzliche Grüße,<br/>Atelier Sinnesküche Team</p>
    </div>
  `;

  // 1. Send the email
  await db.collection("mail").add({
    to: data.email,
    message: {
      subject: `Re: ${data.subject}`,
      html: htmlBody,
    },
  });

  // 2. Update the message record in Firestore
  await msgRef.update({
    status: "read",
    response: replyText,
    respondedAt: admin.firestore.FieldValue.serverTimestamp(),
    respondedBy: request.auth.token.email,
  });

  return { success: true };
});

exports.replyToRentalRequest = onCall({ cors: true }, async (request) => {
  await assertFullAdmin(request);

  const { requestId, replyText } = request.data;
  const docRef = db.collection("rent_requests").doc(requestId);
  const snap = await docRef.get();

  if (!snap.exists)
    throw new HttpsError("not-found", "Rental request not found.");
  const data = snap.data();

  const htmlBody = `
    <div style="font-family: Arial; padding: 30px; background: #fffce3; border: 1px solid #caaff3; border-radius: 12px; color: #1c0700;">
      <h2 style="color: #9960a8; margin-top: 0;">Update regarding your Rental Request</h2>
      <p>Hi ${escapeHtml(data.name)},</p>
      <div style="margin: 20px 0; line-height: 1.6; white-space: pre-wrap;">
        ${escapeHtml(replyText)}
      </div>
      <hr style="border: none; border-top: 1px dashed rgba(28, 7, 0, 0.1); margin: 30px 0;" />
      <p style="font-size: 12px; opacity: 0.6;">Original Request Date: ${data.date}</p>
      <br/><p>Herzliche Grüße,<br/>Atelier Sinnesküche Team</p>
    </div>
  `;

  // 1. Send the email
  await db.collection("mail").add({
    to: data.email,
    message: {
      subject: `Rental Inquiry: Atelier Sinnesküche`,
      html: htmlBody,
    },
  });

  // 2. Update document
  await docRef.update({
    response: replyText,
    respondedAt: admin.firestore.FieldValue.serverTimestamp(),
    respondedBy: request.auth.token.email,
  });

  return { success: true };
});

// ============================================================================
// 8. AVAILABILITY REQUESTS
// ============================================================================

exports.submitAvailabilityRequest = onCall({ cors: true }, async (request) => {
  const { coursePath, selectedDates, guestInfo, currentLang } = request.data;

  try {
    // 1. Gather user info (Logged in user or Guest)
    let userInfo = guestInfo || {};
    let userId = "GUEST_USER";

    if (request.auth) {
      userId = request.auth.uid;
      const userDoc = await db.collection("users").doc(userId).get();
      if (userDoc.exists) {
        const uData = userDoc.data();
        userInfo = {
          firstName: uData.firstName || "",
          lastName: uData.lastName || "",
          email: uData.email || "",
          phone: uData.phone || "",
        };
      }
    }

    // 2. Save the request to the "requests" collection
    const requestDoc = {
      coursePath: coursePath || "Unknown Course",
      selectedDates: selectedDates || [],
      guestInfo: userInfo,
      userId: userId,
      status: "new",
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      language: currentLang || "en",
    };

    const requestRef = await db.collection("requests").add(requestDoc);

    // 3. Fetch Admin Notification Emails
    const settingsSnap = await db
      .collection("admin_settings")
      .doc("requests")
      .get();
    let adminEmails = [];
    if (settingsSnap.exists) {
      const emailString = settingsSnap.data().emails || "";
      adminEmails = emailString
        .split(",")
        .map((e) => e.trim())
        .filter((e) => e.length > 0);
    }

    // 4. Format the Email Content
    const sSnap = await db
      .collection("course_settings")
      .doc((coursePath || "").replace(/\//g, ""))
      .get();
    const sData = sSnap.exists ? sSnap.data() : {};
    const courseName = (
      sData.nameEn ||
      sData.courseName ||
      getCleanCourseKey(coursePath)
    ).toUpperCase();

    const datesHtml = selectedDates
      .map((d) => {
        const parts = d.date.split("-");
        const fDate =
          parts.length === 3 ? `${parts[2]}.${parts[1]}.${parts[0]}` : d.date;
        const extras =
          d.selectedAddons && d.selectedAddons.length > 0
            ? `<div style="font-size: 12px; color: #9960a8; margin-top: 4px;"><strong>+ Extras:</strong> ${d.selectedAddons.length} selected</div>`
            : "";
        return `
        <li style="margin-bottom: 15px; list-style: none; padding: 12px; background: #fff; border-radius: 8px; border: 1px solid #caaff3;">
          <strong style="color: #1c0700;">${fDate}</strong> | ${d.time || "Time TBD"}
          ${extras}
        </li>`;
      })
      .join("");

    const htmlBody = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #fffce3; padding: 30px; border-radius: 12px; color: #1c0700; border: 1px solid #caaff3;">
        <h2 style="color: #4e5f28; margin-top: 0; text-transform: lowercase; font-family: 'Harmond', sans-serif;">new course request</h2>
        <p style="font-size: 16px;">You received a new availability request for <strong>${courseName}</strong>.</p>
        
        <div style="background-color: rgba(202, 175, 243, 0.1); padding: 20px; border-radius: 12px; margin: 20px 0; border: 1px dashed #caaff3;">
          <h3 style="font-size: 14px; color: #9960a8; margin-top: 0; text-transform: uppercase; letter-spacing: 1px;">Contact Details</h3>
          <p style="margin: 5px 0;"><strong>Name:</strong> ${userInfo.firstName} ${userInfo.lastName}</p>
          <p style="margin: 5px 0;"><strong>Email:</strong> <a href="mailto:${userInfo.email}" style="color: #9960a8; text-decoration: none;">${userInfo.email}</a></p>
          ${userInfo.phone ? `<p style="margin: 5px 0;"><strong>Phone:</strong> ${userInfo.phone}</p>` : ""}
        </div>

        <h3 style="font-size: 14px; color: #9960a8; margin-bottom: 10px; text-transform: uppercase; letter-spacing: 1px;">Requested Dates</h3>
        <ul style="padding: 0; margin: 0;">
          ${datesHtml}
        </ul>

        <div style="margin-top: 30px; text-align: center;">
          <a href="https://sinneskueche.ch/admin-sinneskueche?tab=events" style="display: inline-block; padding: 14px 28px; background-color: #9960a8; color: #fffce3; text-decoration: none; border-radius: 100px; font-weight: bold; font-size: 14px;">View in Admin Panel</a>
        </div>
        
        <p style="margin-top: 30px; font-size: 12px; opacity: 0.5; text-align: center;">This is an automated notification from Atelier Sinnesküche.</p>
      </div>
    `;

    // 5. Trigger the Email
    if (adminEmails.length > 0) {
      await db.collection("mail").add({
        to: adminEmails,
        message: {
          subject: `Request: ${courseName}`,
          html: htmlBody,
        },
      });
    }

    return { success: true, requestId: requestRef.id };
  } catch (error) {
    logger.error("Error submitting request:", error);
    throw new HttpsError("internal", "Unable to submit request.");
  }
});

exports.processFreePromoCheckout = onCall({ cors: true }, async (request) => {
  try {
    const {
      coursePath,
      selectedDates,
      promoCode,
      guestInfo,
      currentLang,
      baseUrl,
    } = request.data;
    const origin = baseUrl || "https://sinneskueche.ch";
    const userId = request.auth ? request.auth.uid : "GUEST_USER";

    let finalName = guestInfo
      ? `${guestInfo.firstName} ${guestInfo.lastName}`
      : "Customer";
    let userEmail = guestInfo?.email;
    let userData = null;

    await db.runTransaction(async (t) => {
      // --- 1. PERFORM ALL READS FIRST ---

      // Read Promo Code
      const promoQuerySnap = await t.get(
        db.collection("promo_codes").where("code", "==", promoCode).limit(1),
      );
      if (promoQuerySnap.empty)
        throw new HttpsError("not-found", "Invalid code.");
      const promoRef = promoQuerySnap.docs[0].ref;
      const promoData = promoQuerySnap.docs[0].data();

      if (
        promoData.limitType === "uses" &&
        (promoData.timesUsed || 0) >= (promoData.maxUses || 0)
      ) {
        throw new HttpsError(
          "failed-precondition",
          "Promo code limit reached.",
        );
      }

      if (promoData.limitType === "date" && promoData.expiryDate) {
        const todayStr = new Date().toISOString().split("T")[0];
        if (promoData.expiryDate < todayStr) {
          throw new HttpsError("failed-precondition", "Promo code expired.");
        }
      }

      if (
        promoData.coursePath &&
        promoData.coursePath !== "all" &&
        promoData.coursePath !== coursePath
      ) {
        throw new HttpsError(
          "failed-precondition",
          "Promo code not valid for this course.",
        );
      }

      const isFullyFreeCode =
        promoData.discountType === "free" ||
        (promoData.discountType === "percent" &&
          Number(promoData.discountValue) >= 100) ||
        promoData.discountType === "amount";

      if (!isFullyFreeCode) {
        throw new HttpsError(
          "failed-precondition",
          "Promo code does not cover full checkout.",
        );
      }

      // Read User Data if logged in
      if (userId !== "GUEST_USER") {
        const userSnap = await t.get(db.collection("users").doc(userId));
        if (userSnap.exists) {
          userData = userSnap.data();
          finalName = userData.firstName || finalName;
          userEmail = request.auth.token.email;
        }
      }

      // --- 2. PERFORM ALL WRITES SECOND ---

      // Increment promo code usage
      t.update(promoRef, {
        timesUsed: admin.firestore.FieldValue.increment(1),
      });

      // Create the Bookings in the database
      selectedDates.forEach((d) => {
        t.set(db.collection("bookings").doc(), {
          userId,
          guestName: userId === "GUEST_USER" ? finalName : null,
          guestEmail: userId === "GUEST_USER" ? userEmail : null,
          eventId: d.id,
          date: d.date,
          attendeeName: d.attendeeName || "Customer",
          profileId: d.profileId || "main",
          coursePath: d.link || coursePath,
          selectedAddons: d.selectedAddons || [],
          status: "confirmed",
          lang: currentLang || "en",
          usedCredit: false,
          promoCodeUsed: promoCode,
          timestamp: admin.firestore.FieldValue.serverTimestamp(),
        });
      });
    });

    // 5. Send the Booking Confirmation Email
    await sendBookingEmail(
      null,
      userEmail,
      finalName,
      coursePath,
      selectedDates,
      currentLang || "en",
      userId === "GUEST_USER",
      origin,
      userData,
    );

    return { success: true };
  } catch (error) {
    logger.error("processFreePromoCheckout failed", error);
    throw new HttpsError("internal", error.message);
  }
});

// ============================================================================
// 9. GENERAL EMAIL NOTIFICATIONS
// ============================================================================

exports.sendEmailNotification = onCall({ cors: true }, async (request) => {
  if (!request.auth) {
    throw new HttpsError(
      "unauthenticated",
      "Must be logged in to send notifications.",
    );
  }

  const { to, subject, text } = request.data;

  if (!to || !subject || !text) {
    throw new HttpsError("invalid-argument", "Missing email parameters.");
  }

  const recipient = String(to).trim().toLowerCase();
  if (recipient !== "salut@sinneskueche.ch") {
    await assertFullAdmin(request);
  }

  try {
    // Pushes the email to your existing 'mail' collection trigger
    await db.collection("mail").add({
      to: to,
      message: {
        subject: subject,
        text: text, // Plain text format as requested by the frontend
      },
    });

    return { success: true };
  } catch (error) {
    logger.error("sendEmailNotification failed", error);
    throw new HttpsError("internal", "Unable to send email.");
  }
});

exports.generateCustomPaymentLink = onCall(
  { cors: true, secrets: ["STRIPE_SECRET_KEY"] },
  async (request) => {
    await assertFullAdmin(request);

    const { amount, category, title, description } = request.data;

    try {
      const session = await stripe.checkout.sessions.create({
        payment_method_types: ["card", "twint"],
        line_items: [
          {
            price_data: {
              currency: "chf",
              product_data: {
                name: title || `Payment: ${category}`,
                description: description || undefined,
              },
              unit_amount: Math.round(amount * 100),
            },
            quantity: 1,
          },
        ],
        mode: "payment",
        metadata: {
          mode: "custom_payment",
          category: category,
          userId: request.auth.uid,
        },
        success_url: "https://sinneskueche.ch/success",
        cancel_url: "https://sinneskueche.ch/cancel",
      });

      return { url: session.url };
    } catch (error) {
      logger.error("generateCustomPaymentLink failed", error);
      throw new HttpsError("internal", error.message);
    }
  },
);

// ============================================================================
// 10. STUDIO INVENTORY SCHEDULES & SHOPPING ABO EMAILS
// ============================================================================

const computeNextInventoryDate = (frequency, customDays = 7) => {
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
  return admin.firestore.Timestamp.fromDate(next);
};

const buildShoppingAboEmailHtml = ({ items, lang, firstName, baseUrl }) => {
  const isDe = lang === "de";
  const origin = baseUrl || "https://sinneskueche.ch";
  const directLink = `${origin}/admin-sinneskueche?tab=inventory`;

  const heading = isDe ? "Atelier Einkaufsliste" : "Studio Shopping List";
  const greeting = isDe
    ? `Hallo ${escapeHtml(firstName || "Team")},`
    : `Hi ${escapeHtml(firstName || "Team")},`;
  const intro = isDe
    ? "folgende Artikel stehen aktuell im Atelier Inventar auf der Einkaufsliste:"
    : "the following items are currently on the Studio Inventory shopping list:";
  const ctaText = isDe
    ? "Zum Atelier Inventar öffnen"
    : "Open Studio Inventory";
  const footerNote = isDe
    ? "Du erhältst diese Nachricht über dein aktives Shopping Abo."
    : "You are receiving this email via your active Shopping Abo.";

  const rowsHtml = items
    .map(
      (item) => `
      <li style="list-style: none; margin-bottom: 10px; padding: 12px 16px; background-color: #fdf8e1; border-radius: 10px; border: 1px solid #caaff3; display: flex; justify-content: space-between; align-items: center;">
        <span style="font-weight: bold; color: #1c0700;">${escapeHtml(item.title)}</span>
        <span style="background-color: #9960a8; color: #fffce3; padding: 3px 10px; border-radius: 100px; font-size: 13px; font-weight: bold; margin-left: 12px;">
          ${Number(item.amount || 1)}x
        </span>
      </li>`,
    )
    .join("");

  return {
    subject: isDe
      ? `Atelier Sinnesküche: Einkaufsliste (${items.length} Artikel)`
      : `Atelier Sinnesküche: Shopping List (${items.length} items)`,
    html: `
      <div style="font-family: Arial, sans-serif; color: #1c0700; max-width: 600px; margin: 0 auto; background-color: #fffce3; padding: 30px; border-radius: 14px; border: 1px solid #caaff3;">
        <h2 style="color: #4e5f28; margin-top: 0;">${heading}</h2>
        <p>${greeting}</p>
        <p>${intro}</p>
        <ul style="padding: 0; margin: 20px 0;">
          ${rowsHtml}
        </ul>
        <div style="margin: 28px 0; text-align: center;">
          <a href="${directLink}" style="display: inline-block; padding: 14px 28px; background-color: #9960a8; color: #fffce3; text-decoration: none; border-radius: 100px; font-weight: bold; font-size: 14px;">
            ${ctaText}
          </a>
        </div>
        <p style="font-size: 12px; opacity: 0.65; margin-top: 24px;">${footerNote}</p>
      </div>
    `,
  };
};

exports.processStudioInventory = onSchedule("0 7 * * *", async () => {
  const now = new Date();

  // 1. Process scheduled auto-restock items into studio_shopping_list
  const scheduledSnap = await db
    .collection("studio_inventory")
    .where("restockMode", "==", "schedule")
    .get();

  for (const invDoc of scheduledSnap.docs) {
    const inv = invDoc.data();
    const dueDate = inv.nextAutoAddAt?.toDate
      ? inv.nextAutoAddAt.toDate()
      : null;

    if (!dueDate || dueDate <= now) {
      const addQty = Math.max(1, Number(inv.autoAmount || 1));
      const existingShopSnap = await db
        .collection("studio_shopping_list")
        .where("inventoryItemId", "==", invDoc.id)
        .limit(1)
        .get();

      if (!existingShopSnap.empty) {
        await existingShopSnap.docs[0].ref.update({
          amount: admin.firestore.FieldValue.increment(addQty),
          title: inv.title,
        });
      } else {
        await db.collection("studio_shopping_list").add({
          title: inv.title,
          amount: addQty,
          section: inv.section || "studio",
          category: inv.category || "supplies",
          inventoryItemId: invDoc.id,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });
      }

      await invDoc.ref.update({
        nextAutoAddAt: computeNextInventoryDate(
          inv.scheduleFrequency || "monthly",
          inv.customDays || 7,
        ),
      });
    }
  }

  // 2. Check if there are items on the shopping list before sending Abo emails
  const shoppingSnap = await db.collection("studio_shopping_list").get();
  if (shoppingSnap.empty) return;

  const items = shoppingSnap.docs.map((d) => d.data());

  // 3. Send due Shopping Abo emails
  const subsSnap = await db
    .collection("inventory_subscriptions")
    .where("active", "==", true)
    .get();

  for (const subDoc of subsSnap.docs) {
    const sub = subDoc.data();
    if (!sub.email) continue;

    const nextDue = sub.nextEmailAt?.toDate ? sub.nextEmailAt.toDate() : null;
    if (!nextDue || nextDue <= now) {
      const { subject, html } = buildShoppingAboEmailHtml({
        items,
        lang: sub.lang || "de",
        firstName: sub.firstName || "Team",
        baseUrl: sub.baseUrl || "https://sinneskueche.ch",
      });

      await db.collection("mail").add({
        to: sub.email,
        message: { subject, html },
      });

      await subDoc.ref.update({
        nextEmailAt: computeNextInventoryDate(
          sub.frequency || "weekly",
          sub.customDays || 7,
        ),
        lastSentAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    }
  }
});

exports.sendShoppingAboNow = onCall({ cors: true }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Admin login required.");
  }

  const userSnap = await db.collection("users").doc(request.auth.uid).get();
  const userData = userSnap.exists ? userSnap.data() : {};
  const recipientEmail = userData.email || request.auth.token.email;

  if (!recipientEmail) {
    throw new HttpsError("failed-precondition", "No profile email found.");
  }

  const shoppingSnap = await db.collection("studio_shopping_list").get();
  const items = shoppingSnap.empty
    ? [
        {
          title:
            request.data?.lang === "de"
              ? "Keine offenen Artikel (Test-Vorschau)"
              : "No open items (Test preview)",
          amount: 1,
        },
      ]
    : shoppingSnap.docs.map((d) => d.data());

  const { subject, html } = buildShoppingAboEmailHtml({
    items,
    lang: request.data?.lang || "de",
    firstName: userData.firstName || "Team",
    baseUrl: request.data?.baseUrl || "https://sinneskueche.ch",
  });

  await db.collection("mail").add({
    to: recipientEmail,
    message: { subject, html },
  });

  return { success: true };
});

// ============================================================================
// 11. SELF-MANAGED EMAIL SENDER (REPLACES TRIGGER EMAIL EXTENSION)
// ============================================================================

exports.sendMailOnCreate = onDocumentCreated(
  {
    document: "mail/{mailId}",
    secrets: ["BREVO_SMTP_USER", "BREVO_SMTP_PASS"],
  },
  async (event) => {
    const snap = event.data;
    if (!snap) return;

    const data = snap.data();
    const { to, replyTo, message } = data || {};

    if (!to || !message) {
      logger.warn("Mail document missing 'to' or 'message'", { id: snap.id });
      return;
    }

    const transporter = nodemailer.createTransport({
      host: "smtp-relay.brevo.com",
      port: 587,
      secure: false,
      auth: {
        user: process.env.BREVO_SMTP_USER,
        pass: process.env.BREVO_SMTP_PASS,
      },
    });

    try {
      const info = await transporter.sendMail({
        from: "Atelier Sinnesküche <salut@sinneskueche.ch>",
        to: Array.isArray(to) ? to.join(", ") : to,
        replyTo: replyTo || undefined,
        subject: message.subject || "",
        text: message.text || undefined,
        html: message.html || undefined,
        attachments: message.attachments || undefined,
      });

      await snap.ref.update({
        delivery: {
          state: "SUCCESS",
          messageId: info.messageId,
          endTime: admin.firestore.FieldValue.serverTimestamp(),
        },
      });
    } catch (error) {
      logger.error("Failed to send email via Brevo:", error);
      await snap.ref.update({
        delivery: {
          state: "ERROR",
          error: error.message,
          endTime: admin.firestore.FieldValue.serverTimestamp(),
        },
      });
    }
  },
);
