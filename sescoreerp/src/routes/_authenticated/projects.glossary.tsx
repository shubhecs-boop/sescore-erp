import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, BookOpen, Search } from "lucide-react";
import { useLang } from "@/lib/project-i18n";

export const Route = createFileRoute("/_authenticated/projects/glossary")({ component: GlossaryPage });

type Term = { term: string; cat: string; en: string; hi: string; eg?: string };

const CATS = ["Money", "Schedule", "Site", "Quality & Safety", "Procurement", "Subcontract"] as const;

const TERMS: Term[] = [
  /* Money */
  { term: "Contract Value", cat: "Money", en: "The total amount agreed with the client for the whole project.", hi: "पूरे प्रोजेक्ट के लिए क्लाइंट से तय हुई कुल रकम।", eg: "₹45.60 Cr for the metro corridor." },
  { term: "Approved Budget", cat: "Money", en: "How much we plan to spend to deliver the project — entered as budget lines by cost head in the EVM tab.", hi: "प्रोजेक्ट पूरा करने में हम कितना खर्च करने की योजना रखते हैं — EVM टैब में बजट लाइनों से।" },
  { term: "Actual Expense", cat: "Money", en: "Money already spent: vendor invoices + subcontractor bills + fuel + approved expense claims.", hi: "जो खर्च हो चुका: वेंडर बिल + सबकॉन्ट्रैक्टर बिल + फ्यूल + अप्रूव्ड क्लेम।" },
  { term: "Committed Cost", cat: "Money", en: "Purchase orders issued but not yet invoiced. The money is promised even though it has not left the bank.", hi: "जो PO जारी हैं पर बिल अभी नहीं आया। पैसा अभी बैंक से नहीं गया पर वादा हो चुका है।" },
  { term: "RA Bill (Running Account Bill)", cat: "Money", en: "A periodic bill to the client for work done so far. Each RA bill shows cumulative quantities and deducts retention and advance recovery.", hi: "अब तक हुए काम का क्लाइंट को समय-समय पर भेजा जाने वाला बिल। इसमें कुल मात्रा दिखती है और रिटेंशन व एडवांस कटता है।", eg: "RA-03 for work up to 31 Aug." },
  { term: "Retention", cat: "Money", en: "A percentage (often 5–10%) the client holds back from every bill as security for defects. Released after the defect liability period.", hi: "हर बिल से क्लाइंट जो प्रतिशत (अक्सर 5–10%) सुरक्षा के लिए रोकता है। डिफेक्ट पीरियड के बाद मिलता है।" },
  { term: "Mobilization Advance", cat: "Money", en: "Money the client pays at the start to help set up the site. It is recovered bit by bit from each RA bill.", hi: "साइट शुरू करने के लिए क्लाइंट शुरुआत में जो पैसा देता है। हर RA बिल से थोड़ा-थोड़ा वापस कटता है।" },
  { term: "Billing %", cat: "Money", en: "Gross RA billing as a percentage of the contract value.", hi: "कॉन्ट्रैक्ट वैल्यू का कितना प्रतिशत बिल हो चुका।" },
  { term: "Collection %", cat: "Money", en: "How much of the invoiced amount the client has actually paid.", hi: "भेजे गए इनवॉइस में से क्लाइंट ने कितना भुगतान किया।" },
  { term: "Outstanding / Receivables", cat: "Money", en: "Invoiced to the client but not yet received. 'Overdue' means past the due date.", hi: "क्लाइंट को इनवॉइस भेजा पर पैसा नहीं आया। 'ओवरड्यू' यानी तारीख निकल गई।" },
  { term: "EVM (Earned Value Management)", cat: "Money", en: "A way to compare planned value, earned value and actual cost. SPI < 1 = behind schedule; CPI < 1 = over budget.", hi: "प्लान, हुए काम की वैल्यू और असली खर्च की तुलना। SPI < 1 = देरी; CPI < 1 = बजट से ज़्यादा खर्च।" },
  { term: "Back-charge", cat: "Money", en: "Cost we recover from a subcontractor for damage, rework or materials we supplied on their behalf.", hi: "नुकसान, दोबारा काम या हमारे दिए माल का खर्च जो सबकॉन्ट्रैक्टर से वसूला जाता है।" },

  /* Schedule */
  { term: "Milestone", cat: "Schedule", en: "A key stage of the project with a target date and a weightage. Completing milestones moves the overall progress %.", hi: "प्रोजेक्ट का मुख्य चरण, जिसकी टारगेट तारीख और वेटेज होता है। माइलस्टोन पूरे होने पर कुल प्रगति बढ़ती है।", eg: "M-02 Foundation Work, 30 Jun, 20%." },
  { term: "Weightage", cat: "Schedule", en: "How much a milestone counts towards total progress. All weightages should add up to 100%.", hi: "माइलस्टोन कुल प्रगति में कितना गिना जाता है। सब मिलाकर 100% होना चाहिए।" },
  { term: "Physical Progress", cat: "Schedule", en: "How much of the actual work is done, in percent.", hi: "असली काम कितना प्रतिशत हो गया।" },
  { term: "Time Elapsed", cat: "Schedule", en: "How much of the planned duration has passed. If progress is lower than time elapsed, the project is behind.", hi: "प्लान किए समय का कितना हिस्सा बीत गया। प्रगति इससे कम हो तो प्रोजेक्ट पीछे है।" },
  { term: "Health (On Track / At Risk / Delayed)", cat: "Schedule", en: "A quick verdict from schedule slip, late milestones, budget burn and overdue payments.", hi: "शेड्यूल, लेट माइलस्टोन, बजट और बकाया देखकर एक झटपट फैसला।" },
  { term: "Planned vs Actual Trend", cat: "Schedule", en: "Dashed line = where we should be each month (from milestone dates). Solid line = where we are (from daily reports).", hi: "डॉटेड लाइन = हर महीने कहाँ होना चाहिए था। सॉलिड लाइन = असल में कहाँ हैं।" },

  /* Site */
  { term: "DSR (Daily Site Report)", cat: "Site", en: "The site engineer's daily record: manpower, work done, weather, issues and photos. The PM approves it.", hi: "साइट इंजीनियर का रोज़ का रिकॉर्ड: मैनपावर, हुआ काम, मौसम, दिक्कतें और फोटो। PM इसे अप्रूव करता है।" },
  { term: "Manpower", cat: "Site", en: "Number of workers on site, by trade (mason, helper, electrician…), from the DSR.", hi: "साइट पर मज़दूरों की संख्या, ट्रेड के हिसाब से (मिस्त्री, हेल्पर, इलेक्ट्रीशियन…), DSR से।" },
  { term: "Snag / Punch List", cat: "Site", en: "A defect or unfinished item noticed on site that must be fixed before handover.", hi: "साइट पर दिखी कमी या अधूरा काम जो हैंडओवर से पहले ठीक करना है।" },
  { term: "RFI (Request for Information)", cat: "Site", en: "A formal question from site to the designer or client when a drawing or spec is unclear. Work often waits for the answer.", hi: "ड्रॉइंग या स्पेक साफ़ न हो तो साइट से डिज़ाइनर/क्लाइंट को भेजा औपचारिक सवाल। जवाब तक काम रुकता है।" },
  { term: "Work Items", cat: "Site", en: "All open site items together — snags, RFIs, NCRs and handover checklist — grouped by stage.", hi: "साइट के सारे खुले काम एक साथ — स्नैग, RFI, NCR और हैंडओवर चेकलिस्ट — स्टेज के हिसाब से।" },
  { term: "Handover Checklist", cat: "Site", en: "Items to complete before handing the finished work to the client.", hi: "पूरा काम क्लाइंट को सौंपने से पहले की चेकलिस्ट।" },

  /* Quality & Safety */
  { term: "NCR (Non-Conformance Report)", cat: "Quality & Safety", en: "A record that work or material did not meet the specification. It must be corrected and closed.", hi: "काम या माल स्पेसिफिकेशन के मुताबिक नहीं था — इसका रिकॉर्ड। सुधार कर बंद करना होता है।" },
  { term: "QA Inspection", cat: "Quality & Safety", en: "A checklist-based check of work quality. Result: pass / fail / conditional.", hi: "चेकलिस्ट से काम की क्वालिटी जाँच। नतीजा: पास / फेल / शर्त के साथ।" },
  { term: "HSE Incident", cat: "Quality & Safety", en: "Any safety, health or environment event on site — injury, near miss, spill. Investigated and closed.", hi: "साइट पर सुरक्षा, स्वास्थ्य या पर्यावरण की कोई घटना — चोट, नियर मिस, रिसाव। जाँच कर बंद की जाती है।" },
  { term: "PTW (Permit to Work)", cat: "Quality & Safety", en: "Written permission for risky work (hot work, height, confined space) valid for a fixed time.", hi: "जोखिम वाले काम (हॉट वर्क, ऊँचाई, बंद जगह) के लिए तय समय की लिखित अनुमति।" },
  { term: "Toolbox Talk", cat: "Quality & Safety", en: "A short safety briefing for workers before starting work.", hi: "काम शुरू करने से पहले मज़दूरों को छोटी सुरक्षा ब्रीफिंग।" },

  /* Procurement */
  { term: "Indent", cat: "Procurement", en: "A request from site for material. It goes for approval, then RFQ and PO.", hi: "साइट से माल की माँग। अप्रूवल, फिर RFQ और PO।" },
  { term: "RFQ (Request for Quotation)", cat: "Procurement", en: "Asking vendors for prices before placing an order.", hi: "ऑर्डर देने से पहले वेंडरों से भाव माँगना।" },
  { term: "PO (Purchase Order)", cat: "Procurement", en: "A formal order to a vendor. Open POs count as committed cost.", hi: "वेंडर को औपचारिक ऑर्डर। खुले PO कमिटेड कॉस्ट में गिने जाते हैं।" },
  { term: "GRN (Goods Receipt Note)", cat: "Procurement", en: "Confirms material was received at site/store against a PO.", hi: "PO के मुकाबले माल साइट/स्टोर पर मिल गया — इसकी पुष्टि।" },
  { term: "Vendor Invoice", cat: "Procurement", en: "The supplier's bill against a PO and GRN. Counted in actual expense once accepted.", hi: "PO और GRN के मुकाबले सप्लायर का बिल। स्वीकार होने पर असली खर्च में गिना जाता है।" },

  /* Subcontract */
  { term: "Work Order (WO)", cat: "Subcontract", en: "A contract giving part of the work to a subcontractor, with scope, rates and retention.", hi: "काम का हिस्सा सबकॉन्ट्रैक्टर को देने का कॉन्ट्रैक्ट — स्कोप, रेट और रिटेंशन के साथ।" },
  { term: "SC RA Bill", cat: "Subcontract", en: "A subcontractor's running bill. We certify the quantity, deduct retention, advance and back-charges, then pay.", hi: "सबकॉन्ट्रैक्टर का रनिंग बिल। हम मात्रा सर्टिफाई करते हैं, रिटेंशन/एडवांस/बैक-चार्ज काटते हैं, फिर भुगतान।" },
  { term: "Certified Amount", cat: "Subcontract", en: "The part of a subcontractor's bill we have checked and accepted.", hi: "सबकॉन्ट्रैक्टर के बिल का जो हिस्सा हमने जाँच कर मंज़ूर किया।" },
];

function GlossaryPage() {
  const { lang } = useLang();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("All");
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return TERMS.filter((t) => (cat === "All" || t.cat === cat) && (!s || t.term.toLowerCase().includes(s) || t.en.toLowerCase().includes(s) || t.hi.includes(s)));
  }, [q, cat]);

  return (
    <div>
      <Link to="/projects"><Button variant="ghost" size="sm" className="mb-2"><ArrowLeft className="h-4 w-4 mr-1" />{lang === "hi" ? "प्रोजेक्ट्स" : "Projects"}</Button></Link>
      <PageHeader
        title={lang === "hi" ? "शब्दावली" : "Glossary"}
        subtitle={lang === "hi" ? "प्रोजेक्ट डैशबोर्ड के हर शब्द का आसान मतलब — अंग्रेज़ी और हिंदी में।" : "Plain-language meaning of every term on the project dashboard — in English and Hindi."}
      />
      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={lang === "hi" ? "शब्द खोजें… (जैसे retention, DSR)" : "Search a term… (e.g. retention, DSR)"} className="pl-8" />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {["All", ...CATS].map((c) => (
            <Button key={c} size="sm" variant={cat === c ? "default" : "outline"} className="h-8 text-xs" onClick={() => setCat(c)}>{c}</Button>
          ))}
        </div>
      </div>
      {rows.length === 0 ? (
        <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">No terms match "{q}".</CardContent></Card>
      ) : (
        <div className="grid md:grid-cols-2 gap-3">
          {rows.map((t) => (
            <Card key={t.term} id={t.term.replace(/\W+/g, "-").toLowerCase()}>
              <CardContent className="p-4 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold text-sm flex items-center gap-2"><BookOpen className="h-3.5 w-3.5 text-primary shrink-0" />{t.term}</div>
                  <Badge variant="secondary" className="text-[10px] shrink-0">{t.cat}</Badge>
                </div>
                <p className={`text-sm leading-relaxed ${lang === "hi" ? "text-muted-foreground" : ""}`}>{t.en}</p>
                <p className={`text-sm leading-relaxed ${lang === "hi" ? "" : "text-muted-foreground"}`}>{t.hi}</p>
                {t.eg && <p className="text-xs text-muted-foreground italic">e.g. {t.eg}</p>}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
