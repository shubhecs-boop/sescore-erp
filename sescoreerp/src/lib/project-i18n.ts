// Lightweight EN / हिंदी label switch for the project screens.
// Not a full i18n system: a dictionary of the ~80 labels the dashboard shows,
// plus a hook. Hindi uses everyday Hinglish-in-Devanagari that site teams read.
import { useCallback, useEffect, useState } from "react";

export type Lang = "en" | "hi";
const KEY = "ses.lang";
const EVT = "ses:lang";

export function readLang(): Lang {
  try { return (localStorage.getItem(KEY) as Lang) === "hi" ? "hi" : "en"; } catch { return "en"; }
}
export function writeLang(l: Lang) {
  try { localStorage.setItem(KEY, l); } catch { /* private mode */ }
  window.dispatchEvent(new CustomEvent(EVT));
}

/** Returns `t(label)` → translated label (falls back to the English key) and the current lang. */
export function useLang() {
  const [lang, setLang] = useState<Lang>("en");
  useEffect(() => {
    setLang(readLang());
    const on = () => setLang(readLang());
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  const t = useCallback((en: string) => (lang === "hi" ? (L[en] ?? en) : en), [lang]);
  return { lang, t, setLang: writeLang };
}

/* English label → Hindi label. Keys are the exact English strings used in the UI. */
export const L: Record<string, string> = {
  /* header / actions */
  "Back": "वापस",
  "Edit project": "प्रोजेक्ट एडिट करें",
  "Site report": "साइट रिपोर्ट",
  "Documents": "डॉक्यूमेंट्स",
  "Add milestone": "माइलस्टोन जोड़ें",
  "Project report": "प्रोजेक्ट रिपोर्ट",
  "New project": "नया प्रोजेक्ट",
  "Projects": "प्रोजेक्ट्स",
  "Live execution dashboard across all sites.": "सभी साइटों का लाइव डैशबोर्ड।",
  "No PM assigned": "कोई PM नहीं",
  "Internal": "इंटरनल",
  "Take a tour": "टूर देखें",
  "Glossary": "शब्दावली",
  "Help": "मदद",

  /* tabs */
  "Overview": "ओवरव्यू",
  "Cockpit": "कॉकपिट",
  "Milestones": "माइलस्टोन्स",
  "Site Reports": "साइट रिपोर्ट्स",
  "Work Orders": "वर्क ऑर्डर्स",
  "EVM": "EVM",
  "Schedule Import": "शेड्यूल इम्पोर्ट",
  "RA Bills": "RA बिल्स",
  "SC RA Bills": "SC RA बिल्स",
  "Back-charges": "बैक-चार्जेस",
  "Retention": "रिटेंशन",
  "Gallery": "गैलरी",

  /* views */
  "Executive view": "एग्ज़िक्यूटिव व्यू",
  "Project manager view": "प्रोजेक्ट मैनेजर व्यू",
  "Finance view": "फाइनेंस व्यू",
  "Site view": "साइट व्यू",
  "Read-only view": "केवल देखने का व्यू",

  /* KPIs */
  "Contract Value": "कॉन्ट्रैक्ट वैल्यू",
  "Approved Budget": "अप्रूव्ड बजट",
  "Actual Expense": "असली खर्च",
  "Committed Cost": "कमिटेड कॉस्ट",
  "Remaining": "बचा हुआ बजट",
  "Billing": "बिलिंग",
  "Collection": "कलेक्शन",
  "Not set": "सेट नहीं",
  "Manpower on site": "साइट पर मैनपावर",
  "Manpower": "मैनपावर",
  "DSR to approve": "DSR अप्रूव करने हैं",
  "Open Snags": "खुले स्नैग्स",
  "Open snags": "खुले स्नैग्स",
  "Open RFIs": "खुले RFI",
  "Open NCRs": "खुले NCR",
  "HSE Incidents": "HSE घटनाएँ",
  "HSE incidents": "HSE घटनाएँ",
  "Active Permits": "एक्टिव परमिट",
  "Active permits": "एक्टिव परमिट",
  "QA Pass Rate": "QA पास रेट",
  "QA pass rate": "QA पास रेट",
  "Overall Progress": "कुल प्रगति",
  "Time Elapsed": "बीता समय",
  "Days Remaining": "बचे दिन",
  "Total projects": "कुल प्रोजेक्ट",
  "Active": "चालू",
  "At risk": "जोखिम में",
  "Delayed": "देरी से",
  "Order book": "ऑर्डर बुक",
  "Billed to date": "अब तक बिल",
  "Collected": "वसूल हुआ",
  "Outstanding": "बकाया",
  "Completed": "पूरा",
  "Manpower today": "आज मैनपावर",
  "DSR missing today": "आज DSR नहीं",

  /* cards */
  "Project Progress": "प्रोजेक्ट प्रगति",
  "Budget vs Actual": "बजट बनाम असली खर्च",
  "Progress Trend": "प्रगति ट्रेंड",
  "Project Details": "प्रोजेक्ट विवरण",
  "Management Actions": "ज़रूरी कार्रवाई",
  "Work Items Overview": "काम की स्थिति",
  "Risk Register": "रिस्क रजिस्टर",
  "Project Timeline": "प्रोजेक्ट टाइमलाइन",
  "Recent Activity": "हाल की गतिविधि",
  "AI Project Assistant": "AI प्रोजेक्ट असिस्टेंट",
  "Billing & Collections": "बिलिंग और कलेक्शन",
  "Subcontractors": "सबकॉन्ट्रैक्टर",
  "Procurement": "खरीद",
  "HSE & Quality": "HSE और क्वालिटी",
  "Site Registers": "साइट रजिस्टर",
  "Schedule": "शेड्यूल",
  "Manpower — last 7 DSRs": "मैनपावर — पिछले 7 DSR",
  "Upcoming milestones": "आने वाले माइलस्टोन",
  "View All": "सभी देखें",
  "Today for you": "आज आपके लिए",
  "Getting started": "शुरुआत करें",
  "of": "में से",
  "complete": "पूरे",

  /* legend / small */
  "In Progress": "चल रहा",
  "Not Started": "शुरू नहीं",
  "To Do": "करना है",
  "Review": "रिव्यू",
  "Overall": "कुल",
  "Total Items": "कुल आइटम",
  "Planned": "प्लान",
  "Actual": "असली",
  "Budget": "बजट",
  "Contract": "कॉन्ट्रैक्ट",
  "Time elapsed": "बीता समय",
  "vs plan": "प्लान के मुकाबले",
  "Project ID": "प्रोजेक्ट ID",
  "Client": "क्लाइंट",
  "Project Manager": "प्रोजेक्ट मैनेजर",
  "Start Date": "शुरू तारीख",
  "Planned Completion": "पूरा होने की तारीख",
  "Location": "जगह",
  "Unassigned": "असाइन नहीं",
  "Milestone": "माइलस्टोन",
  "Target": "टारगेट",
  "Status": "स्थिति",
  "Risk": "रिस्क",
  "Prob": "संभावना",
  "Impact": "असर",
  "Score": "स्कोर",
  "Level": "स्तर",
  "Nothing pending — all clear.": "कुछ बाकी नहीं — सब ठीक है।",
  "No milestones yet.": "अभी कोई माइलस्टोन नहीं।",
  "No active risks detected.": "कोई रिस्क नहीं मिला।",
  "On Track": "सही चल रहा",
  "At Risk": "जोखिम में",
  "Not started": "शुरू नहीं",
  "Ask": "पूछें",
  "Ask about this project…": "इस प्रोजेक्ट के बारे में पूछें…",
};
