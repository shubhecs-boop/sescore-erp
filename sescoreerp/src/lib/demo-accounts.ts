import type { AppRole } from "@/hooks/use-auth";

export interface DemoAccount {
  label: string;
  description: string;
  email: string;
  password: string;
  role: AppRole;
  full_name: string;
  designation: string;
  department: string;
}

/** Demo accounts auto-provisioned by Admin → Permissions → "Seed demo accounts". */
export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    label: "Master Admin",
    description: "Full access — all modules, users, permissions, settings.",
    email: "demo.admin@sesprojects.test",
    password: "DemoAdmin@2026",
    role: "admin",
    full_name: "Demo Master Admin",
    designation: "System Administrator",
    department: "Administration",
  },
  {
    label: "HR",
    description: "Employees, payroll, leave, attendance, Form 16.",
    email: "demo.hr@sesprojects.test",
    password: "DemoHR@2026",
    role: "hr",
    full_name: "Demo HR Manager",
    designation: "HR Manager",
    department: "Human Resources",
  },
  {
    label: "Finance",
    description: "Bills, invoices, payments, GST, ledgers, payroll approval.",
    email: "demo.finance@sesprojects.test",
    password: "DemoFinance@2026",
    role: "accounts",
    full_name: "Demo Finance Lead",
    designation: "Finance Controller",
    department: "Finance & Accounts",
  },
  {
    label: "Project Manager",
    description: "Projects, BOQ, RA bills, RFI, NCR, site teams.",
    email: "demo.pm@sesprojects.test",
    password: "DemoPM@2026",
    role: "project_manager",
    full_name: "Demo Project Manager",
    designation: "Project Manager",
    department: "Projects",
  },
  {
    label: "Vendor",
    description: "Read-only portal — own POs, GRNs, invoices, payment status.",
    email: "demo.vendor@sesprojects.test",
    password: "DemoVendor@2026",
    role: "vendor",
    full_name: "Demo Vendor",
    designation: "Authorized Signatory",
    department: "External",
  },
];
