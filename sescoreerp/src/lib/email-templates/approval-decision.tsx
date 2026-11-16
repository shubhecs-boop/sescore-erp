import React from "react";
import { Body, Container, Head, Heading, Html, Preview, Section, Text, Button, Hr } from "@react-email/components";
import type { TemplateEntry } from "./registry";
import { SITE_NAME, BRAND_PRIMARY, BRAND_BG_TINT, BRAND_INK, BRAND_MUTED } from "./brand";

interface Props {
  recipientName?: string;
  approvalType: string;
  refNo: string;
  title: string;
  decision: "approved" | "rejected" | "returned";
  approverName?: string;
  comment?: string;
  link?: string;
}

const TONES: Record<Props["decision"], { tone: string; label: string }> = {
  approved: { tone: "#15803d", label: "APPROVED" },
  rejected: { tone: "#b91c1c", label: "REJECTED" },
  returned: { tone: "#b45309", label: "RETURNED FOR REVISION" },
};

const ApprovalDecisionEmail = ({ recipientName, approvalType, refNo, title, decision, approverName, comment, link }: Props) => {
  const t = TONES[decision] ?? TONES.approved;
  return (
    <Html lang="en" dir="ltr">
      <Head />
      <Preview>{t.label}: {refNo} — {title}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={brandBar}><Text style={brandWord}>{SITE_NAME}</Text></Section>
          <Section style={card}>
            <Text style={{ ...pill, backgroundColor: t.tone }}>{t.label}</Text>
            <Heading style={h1}>{approvalType} {refNo}</Heading>
            <Text style={subMeta}>{title}</Text>
            <Text style={text}>
              {recipientName ? `Hi ${recipientName}, ` : ""}{approverName ?? "The approver"} has{" "}
              <strong style={{ color: t.tone }}>{decision}</strong> your {approvalType.toLowerCase()}.
            </Text>
            {comment && (
              <Section style={notesBox}>
                <Text style={notesLabel}>Approver comment</Text>
                <Text style={notesText}>{comment}</Text>
              </Section>
            )}
            {link && (
              <Section style={{ textAlign: "center", marginTop: 22 }}>
                <Button href={link} style={{ ...btn, backgroundColor: t.tone }}>Open record</Button>
              </Section>
            )}
            <Hr style={hr} />
            <Text style={footer}>This decision is recorded in the audit log.</Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
};

export const template = {
  component: ApprovalDecisionEmail,
  subject: (d: Record<string, any>) => `[${(d.decision ?? "decision").toString().toUpperCase()}] ${d.approvalType ?? ""} ${d.refNo ?? ""}`.trim(),
  displayName: "Approval decision",
  previewData: {
    recipientName: "Rohit",
    approvalType: "Purchase Order",
    refNo: "PO-2026-0117",
    title: "Steel TMT 25mm — 18 MT for HBL bridge",
    decision: "approved",
    approverName: "Anita (Finance Director)",
    comment: "Approved with revised payment terms (50% advance, 50% on delivery).",
    link: "https://example.com/approvals/po-2026-0117",
  },
} satisfies TemplateEntry;

const main = { backgroundColor: "#ffffff", fontFamily: "Inter, Arial, sans-serif" };
const container = { padding: "0", maxWidth: "600px" };
const brandBar = { backgroundColor: BRAND_PRIMARY, padding: "16px 24px", borderRadius: "8px 8px 0 0" };
const brandWord = { color: "#ffffff", fontSize: "14px", fontWeight: 700, letterSpacing: "0.08em", margin: 0 };
const card = { padding: "28px", border: "1px solid #eceff3", borderTop: "none", borderRadius: "0 0 8px 8px" };
const pill = { display: "inline-block", color: "#fff", fontSize: "10px", fontWeight: 700, letterSpacing: "0.06em", padding: "4px 10px", borderRadius: "999px", margin: "0 0 14px" };
const h1 = { fontSize: "20px", color: BRAND_INK, margin: "0 0 4px", lineHeight: "1.3" };
const subMeta = { fontSize: "13px", color: BRAND_MUTED, margin: "0 0 14px" };
const text = { fontSize: "14px", color: BRAND_INK, lineHeight: "1.6", margin: "10px 0 16px" };
const notesBox = { backgroundColor: BRAND_BG_TINT, borderLeft: `3px solid ${BRAND_PRIMARY}`, padding: "10px 14px", marginTop: 6, borderRadius: "4px" };
const notesLabel = { fontSize: "11px", color: BRAND_MUTED, fontWeight: 600, margin: "0 0 4px", textTransform: "uppercase" as const, letterSpacing: "0.05em" };
const notesText = { fontSize: "13px", color: BRAND_INK, lineHeight: "1.5", margin: 0 };
const btn = { color: "#ffffff", padding: "12px 24px", borderRadius: "6px", textDecoration: "none", fontSize: "14px", fontWeight: 600 };
const hr = { borderColor: "#eceff3", margin: "22px 0 12px" };
const footer = { fontSize: "11px", color: BRAND_MUTED, lineHeight: "1.5", margin: 0 };
