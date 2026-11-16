import React from "react";
import { Body, Container, Head, Heading, Html, Preview, Section, Text, Button, Hr, Row, Column } from "@react-email/components";
import type { TemplateEntry } from "./registry";
import { SITE_NAME, BRAND_PRIMARY, BRAND_PRIMARY_DARK, BRAND_BG_TINT, BRAND_INK, BRAND_MUTED } from "./brand";

interface Props {
  recipientName?: string;
  tenderTitle: string;
  tenderRef?: string;
  portal?: string;
  client?: string;
  changeType: "new" | "amendment" | "deadline_extended" | "deadline_changed" | "documents_uploaded" | "result_published" | "withdrawn";
  summary?: string;
  oldDueDate?: string;
  newDueDate?: string;
  emdAmount?: string;
  estimatedValue?: string;
  link?: string;
}

const CHANGE_LABEL: Record<Props["changeType"], { label: string; tone: string }> = {
  new: { label: "New tender", tone: BRAND_PRIMARY },
  amendment: { label: "Tender amendment", tone: "#b45309" },
  deadline_extended: { label: "Deadline extended", tone: "#0e7490" },
  deadline_changed: { label: "Deadline changed", tone: "#b45309" },
  documents_uploaded: { label: "New documents", tone: "#0e7490" },
  result_published: { label: "Result published", tone: "#15803d" },
  withdrawn: { label: "Withdrawn", tone: "#b91c1c" },
};

const TenderUpdateEmail = ({
  recipientName,
  tenderTitle,
  tenderRef,
  portal,
  client,
  changeType,
  summary,
  oldDueDate,
  newDueDate,
  emdAmount,
  estimatedValue,
  link,
}: Props) => {
  const meta = CHANGE_LABEL[changeType] ?? CHANGE_LABEL.new;
  return (
    <Html lang="en" dir="ltr">
      <Head />
      <Preview>{meta.label}: {tenderTitle}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={brandBar}>
            <Text style={brandWord}>{SITE_NAME}</Text>
          </Section>
          <Section style={card}>
            <Text style={{ ...pill, backgroundColor: meta.tone }}>{meta.label.toUpperCase()}</Text>
            <Heading style={h1}>{tenderTitle}</Heading>
            {(tenderRef || portal || client) && (
              <Text style={subMeta}>
                {[tenderRef && `Ref ${tenderRef}`, portal, client].filter(Boolean).join(" · ")}
              </Text>
            )}

            {summary && <Text style={text}>{recipientName ? `Hi ${recipientName}, ` : ""}{summary}</Text>}

            <Section style={kvBox}>
              {estimatedValue && (
                <Row>
                  <Column style={kvLabel}>Estimated value</Column>
                  <Column style={kvValue}>{estimatedValue}</Column>
                </Row>
              )}
              {emdAmount && (
                <Row>
                  <Column style={kvLabel}>EMD</Column>
                  <Column style={kvValue}>{emdAmount}</Column>
                </Row>
              )}
              {oldDueDate && (
                <Row>
                  <Column style={kvLabel}>Previous deadline</Column>
                  <Column style={{ ...kvValue, textDecoration: "line-through", color: BRAND_MUTED }}>{oldDueDate}</Column>
                </Row>
              )}
              {newDueDate && (
                <Row>
                  <Column style={kvLabel}>{oldDueDate ? "Revised deadline" : "Submission due"}</Column>
                  <Column style={{ ...kvValue, color: BRAND_PRIMARY_DARK, fontWeight: 700 }}>{newDueDate}</Column>
                </Row>
              )}
            </Section>

            {link && (
              <Section style={{ textAlign: "center", marginTop: 24 }}>
                <Button href={link} style={btn}>Open tender</Button>
              </Section>
            )}

            <Hr style={hr} />
            <Text style={footer}>You are receiving this because you follow tender activity in {SITE_NAME}. Manage alerts in Notifications → Preferences.</Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
};

export const template = {
  component: TenderUpdateEmail,
  subject: (d: Record<string, any>) => {
    const meta = CHANGE_LABEL[(d.changeType as Props["changeType"]) ?? "new"] ?? CHANGE_LABEL.new;
    return `[${meta.label}] ${d.tenderTitle ?? "Tender update"}`;
  },
  displayName: "Tender update",
  previewData: {
    recipientName: "Priya",
    tenderTitle: "Construction of 2-lane bypass at Hubli",
    tenderRef: "NHAI/2026/HBL/0042",
    portal: "eProcure GoI",
    client: "NHAI",
    changeType: "amendment",
    summary: "An amendment was published. EMD increased and bid deadline pushed by 7 days.",
    oldDueDate: "12 May 2026, 15:00",
    newDueDate: "19 May 2026, 15:00",
    emdAmount: "₹ 8,50,000",
    estimatedValue: "₹ 12.4 Cr",
    link: "https://example.com/tenders/abc",
  },
} satisfies TemplateEntry;

const main = { backgroundColor: "#ffffff", fontFamily: "Inter, Arial, sans-serif" };
const container = { padding: "0", maxWidth: "600px" };
const brandBar = { backgroundColor: BRAND_PRIMARY, padding: "16px 24px", borderRadius: "8px 8px 0 0" };
const brandWord = { color: "#ffffff", fontSize: "14px", fontWeight: 700, letterSpacing: "0.08em", margin: 0 };
const card = { padding: "28px 28px 24px", border: "1px solid #eceff3", borderTop: "none", borderRadius: "0 0 8px 8px" };
const pill = { display: "inline-block", color: "#fff", fontSize: "10px", fontWeight: 700, letterSpacing: "0.06em", padding: "4px 10px", borderRadius: "999px", margin: "0 0 14px" };
const h1 = { fontSize: "22px", color: BRAND_INK, margin: "0 0 6px", lineHeight: "1.3" };
const subMeta = { fontSize: "12px", color: BRAND_MUTED, margin: "0 0 14px" };
const text = { fontSize: "14px", color: BRAND_INK, lineHeight: "1.6", margin: "12px 0 18px" };
const kvBox = { backgroundColor: BRAND_BG_TINT, borderRadius: "8px", padding: "14px 16px", marginTop: "8px" };
const kvLabel = { fontSize: "12px", color: BRAND_MUTED, padding: "4px 0", width: "45%" };
const kvValue = { fontSize: "13px", color: BRAND_INK, padding: "4px 0", textAlign: "right" as const, fontWeight: 600 };
const btn = { backgroundColor: BRAND_PRIMARY, color: "#ffffff", padding: "11px 22px", borderRadius: "6px", textDecoration: "none", fontSize: "14px", fontWeight: 600 };
const hr = { borderColor: "#eceff3", margin: "24px 0 12px" };
const footer = { fontSize: "11px", color: BRAND_MUTED, lineHeight: "1.5", margin: 0 };
