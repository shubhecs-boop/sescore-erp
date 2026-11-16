import React from "react";
import { Body, Container, Head, Heading, Html, Preview, Section, Text, Button, Hr, Row, Column } from "@react-email/components";
import type { TemplateEntry } from "./registry";
import { SITE_NAME, BRAND_PRIMARY, BRAND_BG_TINT, BRAND_INK, BRAND_MUTED } from "./brand";

interface DprStat { label: string; value: string | number; tone?: "ok" | "warn" | "bad" }
interface Props {
  recipientName?: string;
  projectName: string;
  reportDate: string;
  preparedBy?: string;
  weather?: string;
  stats?: DprStat[];
  highlights?: string[];
  issues?: string[];
  manpower?: string;
  link?: string;
}

const TONE_COLOR: Record<NonNullable<DprStat["tone"]>, string> = {
  ok: "#15803d",
  warn: "#b45309",
  bad: "#b91c1c",
};

const DailyReportEmail = ({
  recipientName,
  projectName,
  reportDate,
  preparedBy,
  weather,
  stats = [],
  highlights = [],
  issues = [],
  manpower,
  link,
}: Props) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>DPR — {projectName} · {reportDate}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Section style={brandBar}>
          <Text style={brandWord}>{SITE_NAME}</Text>
          <Text style={brandSub}>Daily Progress Report</Text>
        </Section>
        <Section style={card}>
          <Heading style={h1}>{projectName}</Heading>
          <Text style={subMeta}>{reportDate}{preparedBy ? ` · prepared by ${preparedBy}` : ""}{weather ? ` · weather: ${weather}` : ""}</Text>
          {recipientName && <Text style={text}>Hi {recipientName}, here is the daily progress snapshot.</Text>}

          {stats.length > 0 && (
            <Section style={statsGrid}>
              {stats.map((s, i) => (
                <Row key={i}>
                  <Column style={statLabel}>{s.label}</Column>
                  <Column style={{ ...statValue, color: s.tone ? TONE_COLOR[s.tone] : BRAND_INK }}>{s.value}</Column>
                </Row>
              ))}
            </Section>
          )}

          {manpower && (
            <Text style={inline}>
              <span style={inlineLabel}>Manpower on site: </span>
              <span style={inlineVal}>{manpower}</span>
            </Text>
          )}

          {highlights.length > 0 && (
            <>
              <Text style={sectionLabel}>Today&apos;s highlights</Text>
              <Section>{highlights.map((h, i) => (
                <Text key={i} style={bulletGood}>✓ {h}</Text>
              ))}</Section>
            </>
          )}

          {issues.length > 0 && (
            <>
              <Text style={sectionLabel}>Open issues / blockers</Text>
              <Section>{issues.map((h, i) => (
                <Text key={i} style={bulletBad}>! {h}</Text>
              ))}</Section>
            </>
          )}

          {link && (
            <Section style={{ textAlign: "center", marginTop: 22 }}>
              <Button href={link} style={btn}>Open full report</Button>
            </Section>
          )}

          <Hr style={hr} />
          <Text style={footer}>You receive this digest because you are a stakeholder on this project. Manage in Notifications → Preferences.</Text>
        </Section>
      </Container>
    </Body>
  </Html>
);

export const template = {
  component: DailyReportEmail,
  subject: (d: Record<string, any>) => `[DPR] ${d.projectName ?? "Project"} — ${d.reportDate ?? ""}`.trim(),
  displayName: "Daily progress report",
  previewData: {
    recipientName: "Vikram",
    projectName: "Hubli Bypass Pkg-2",
    reportDate: "9 May 2026",
    preparedBy: "Site Engineer Suresh",
    weather: "Clear, 31°C",
    manpower: "84 (skilled 32 · unskilled 52)",
    stats: [
      { label: "Concrete poured (m³)", value: "146 / 150", tone: "ok" },
      { label: "Reinforcement tied (MT)", value: "22.4", tone: "ok" },
      { label: "Schedule variance", value: "+1.2%", tone: "ok" },
      { label: "Safety incidents", value: 0, tone: "ok" },
      { label: "Open NCRs", value: 2, tone: "warn" },
    ],
    highlights: ["Pier P-7 cap concreting completed", "Approach road formation 85% done"],
    issues: ["Aggregate supply delayed by 1 day — vendor escalation done", "Surveyor leave — re-assigned"],
    link: "https://example.com/projects/hbl/dsr/2026-05-09",
  },
} satisfies TemplateEntry;

const main = { backgroundColor: "#ffffff", fontFamily: "Inter, Arial, sans-serif" };
const container = { padding: "0", maxWidth: "600px" };
const brandBar = { backgroundColor: BRAND_PRIMARY, padding: "18px 24px", borderRadius: "8px 8px 0 0" };
const brandWord = { color: "#ffffff", fontSize: "14px", fontWeight: 700, letterSpacing: "0.08em", margin: 0 };
const brandSub = { color: "#ffffff", opacity: 0.85, fontSize: "11px", margin: "2px 0 0" };
const card = { padding: "28px", border: "1px solid #eceff3", borderTop: "none", borderRadius: "0 0 8px 8px" };
const h1 = { fontSize: "20px", color: BRAND_INK, margin: "0 0 4px", lineHeight: "1.3" };
const subMeta = { fontSize: "12px", color: BRAND_MUTED, margin: "0 0 14px" };
const text = { fontSize: "14px", color: BRAND_INK, lineHeight: "1.6", margin: "8px 0 16px" };
const statsGrid = { backgroundColor: BRAND_BG_TINT, borderRadius: "8px", padding: "12px 16px", margin: "8px 0 14px" };
const statLabel = { fontSize: "12px", color: BRAND_MUTED, padding: "5px 0", width: "60%" };
const statValue = { fontSize: "13px", padding: "5px 0", textAlign: "right" as const, fontWeight: 700 };
const inline = { fontSize: "13px", color: BRAND_INK, margin: "0 0 14px" };
const inlineLabel = { color: BRAND_MUTED };
const inlineVal = { fontWeight: 600 };
const sectionLabel = { fontSize: "11px", color: BRAND_MUTED, fontWeight: 700, margin: "12px 0 6px", textTransform: "uppercase" as const, letterSpacing: "0.06em" };
const bulletGood = { fontSize: "13px", color: "#15803d", margin: "3px 0", lineHeight: "1.5" };
const bulletBad = { fontSize: "13px", color: "#b91c1c", margin: "3px 0", lineHeight: "1.5" };
const btn = { backgroundColor: BRAND_PRIMARY, color: "#ffffff", padding: "12px 24px", borderRadius: "6px", textDecoration: "none", fontSize: "14px", fontWeight: 600 };
const hr = { borderColor: "#eceff3", margin: "22px 0 12px" };
const footer = { fontSize: "11px", color: BRAND_MUTED, lineHeight: "1.5", margin: 0 };
