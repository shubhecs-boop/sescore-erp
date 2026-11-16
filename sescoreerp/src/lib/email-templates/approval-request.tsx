import React from "react";
import { Body, Container, Head, Heading, Html, Preview, Section, Text, Button, Hr, Row, Column } from "@react-email/components";
import type { TemplateEntry } from "./registry";
import { SITE_NAME, BRAND_PRIMARY, BRAND_BG_TINT, BRAND_INK, BRAND_MUTED } from "./brand";

interface Props {
  recipientName?: string;
  approverRole?: string;
  requesterName?: string;
  approvalType: string;
  refNo: string;
  title: string;
  amount?: string;
  category?: string;
  project?: string;
  notes?: string;
  link?: string;
  deadline?: string;
}

const ApprovalRequestEmail = ({
  recipientName,
  approverRole,
  requesterName,
  approvalType,
  refNo,
  title,
  amount,
  category,
  project,
  notes,
  link,
  deadline,
}: Props) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>{approvalType} approval needed: {title}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Section style={brandBar}>
          <Text style={brandWord}>{SITE_NAME}</Text>
          <Text style={brandSub}>Approval workflow</Text>
        </Section>
        <Section style={card}>
          <Text style={pill}>ACTION REQUIRED</Text>
          <Heading style={h1}>{approvalType} approval — {refNo}</Heading>
          <Text style={subMeta}>Raised by {requesterName ?? "—"}{project ? ` · ${project}` : ""}</Text>

          <Text style={text}>
            {recipientName ? `Hi ${recipientName}, ` : ""}a new {approvalType.toLowerCase()} is awaiting your decision{approverRole ? ` as ${approverRole}` : ""}.
          </Text>

          <Section style={kvBox}>
            <Row><Column style={kvLabel}>Subject</Column><Column style={kvValue}>{title}</Column></Row>
            {amount && <Row><Column style={kvLabel}>Amount</Column><Column style={{ ...kvValue, color: BRAND_PRIMARY, fontWeight: 700 }}>{amount}</Column></Row>}
            {category && <Row><Column style={kvLabel}>Category</Column><Column style={kvValue}>{category}</Column></Row>}
            {deadline && <Row><Column style={kvLabel}>Decision needed by</Column><Column style={kvValue}>{deadline}</Column></Row>}
          </Section>

          {notes && (
            <Section style={notesBox}>
              <Text style={notesLabel}>Notes from requester</Text>
              <Text style={notesText}>{notes}</Text>
            </Section>
          )}

          {link && (
            <Section style={{ textAlign: "center", marginTop: 22 }}>
              <Button href={link} style={btn}>Review &amp; decide</Button>
            </Section>
          )}

          <Hr style={hr} />
          <Text style={footer}>You will see this in your in-app inbox too. Decisions are audit-logged with timestamp and IP.</Text>
        </Section>
      </Container>
    </Body>
  </Html>
);

export const template = {
  component: ApprovalRequestEmail,
  subject: (d: Record<string, any>) => `[Approval] ${d.approvalType ?? "Request"} — ${d.refNo ?? ""} · ${d.title ?? ""}`.trim(),
  displayName: "Approval request",
  previewData: {
    recipientName: "Anita",
    approverRole: "Finance Director",
    requesterName: "Rohit (Project Manager)",
    approvalType: "Purchase Order",
    refNo: "PO-2026-0117",
    title: "Steel TMT 25mm — 18 MT for HBL bridge",
    amount: "₹ 14,28,500",
    category: "Civil — Reinforcement",
    project: "Hubli Bypass Pkg-2",
    deadline: "10 May 2026, 18:00",
    notes: "Vendor offered 2.5% advance discount. Stock needed on site by 14 May for slab pour.",
    link: "https://example.com/approvals/po-2026-0117",
  },
} satisfies TemplateEntry;

const main = { backgroundColor: "#ffffff", fontFamily: "Inter, Arial, sans-serif" };
const container = { padding: "0", maxWidth: "600px" };
const brandBar = { backgroundColor: BRAND_PRIMARY, padding: "18px 24px", borderRadius: "8px 8px 0 0" };
const brandWord = { color: "#ffffff", fontSize: "14px", fontWeight: 700, letterSpacing: "0.08em", margin: 0 };
const brandSub = { color: "#ffffff", opacity: 0.8, fontSize: "11px", margin: "2px 0 0" };
const card = { padding: "28px", border: "1px solid #eceff3", borderTop: "none", borderRadius: "0 0 8px 8px" };
const pill = { display: "inline-block", color: "#fff", backgroundColor: BRAND_PRIMARY, fontSize: "10px", fontWeight: 700, letterSpacing: "0.06em", padding: "4px 10px", borderRadius: "999px", margin: "0 0 14px" };
const h1 = { fontSize: "20px", color: BRAND_INK, margin: "0 0 4px", lineHeight: "1.3" };
const subMeta = { fontSize: "12px", color: BRAND_MUTED, margin: "0 0 16px" };
const text = { fontSize: "14px", color: BRAND_INK, lineHeight: "1.6", margin: "10px 0 16px" };
const kvBox = { backgroundColor: BRAND_BG_TINT, borderRadius: "8px", padding: "14px 16px" };
const kvLabel = { fontSize: "12px", color: BRAND_MUTED, padding: "4px 0", width: "45%" };
const kvValue = { fontSize: "13px", color: BRAND_INK, padding: "4px 0", textAlign: "right" as const, fontWeight: 600 };
const notesBox = { backgroundColor: "#f9fafb", borderLeft: `3px solid ${BRAND_PRIMARY}`, padding: "10px 14px", marginTop: 14, borderRadius: "4px" };
const notesLabel = { fontSize: "11px", color: BRAND_MUTED, fontWeight: 600, margin: "0 0 4px", textTransform: "uppercase" as const, letterSpacing: "0.05em" };
const notesText = { fontSize: "13px", color: BRAND_INK, lineHeight: "1.5", margin: 0 };
const btn = { backgroundColor: BRAND_PRIMARY, color: "#ffffff", padding: "12px 24px", borderRadius: "6px", textDecoration: "none", fontSize: "14px", fontWeight: 600 };
const hr = { borderColor: "#eceff3", margin: "22px 0 12px" };
const footer = { fontSize: "11px", color: BRAND_MUTED, lineHeight: "1.5", margin: 0 };
