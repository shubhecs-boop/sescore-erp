import React from "react";

export interface TemplateEntry {
  component: React.ComponentType<any>;
  subject: string | ((data: Record<string, any>) => string);
  to?: string;
  displayName?: string;
  previewData?: Record<string, any>;
}

import { template as tenderUpdate } from "./tender-update";
import { template as approvalRequest } from "./approval-request";
import { template as approvalDecision } from "./approval-decision";
import { template as dailyReport } from "./daily-report";

export const TEMPLATES: Record<string, TemplateEntry> = {
  "tender-update": tenderUpdate,
  "approval-request": approvalRequest,
  "approval-decision": approvalDecision,
  "daily-report": dailyReport,
};
