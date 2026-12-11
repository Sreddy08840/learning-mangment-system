import { env } from "../config/env";
import { getGoogleAccessToken, isGoogleConfigured } from "./google-auth.service";

const SHEETS_SCOPES = ["https://www.googleapis.com/auth/spreadsheets"];

export const SHEET_SYNC_COLUMNS = [
  "Student ID",
  "Registration Status",
  "LMS Account Status",
  "Offer Letter Status",
  "Offer Letter Drive URL",
  "Invoice Number",
  "Invoice Status",
  "Amount Paid",
  "Invoice Drive URL",
  "Email Delivery Status",
  "SMS Delivery Status",
  "Enrollment Status",
  "Registration Timestamp",
  "Last Updated",
] as const;

export interface SheetSyncRowData {
  email: string;
  fullName: string;
  mobileNumber?: string | null;
  domainSelected: string;
  courseDuration: string;
  sheetRowNumber?: number | null;
  studentCode: string;
  registrationStatus: string;
  lmsAccountStatus: string;
  offerLetterStatus: string;
  offerLetterDriveUrl?: string | null;
  invoiceNumber?: string | null;
  invoiceStatus: string;
  paidAmount?: number | null;
  invoiceDriveUrl?: string | null;
  emailDeliveryStatus: string;
  smsDeliveryStatus: string;
  enrollmentStatus: string;
  registrationDate: Date;
}

export function columnIndexToA1(zeroBasedIndex: number): string {
  let n = zeroBasedIndex + 1;
  let result = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase().replace(/\s+/g, " ");
}

async function resolveSheetTabName(
  spreadsheetId: string,
  accessToken: string,
): Promise<string> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId,
  )}?fields=sheets.properties`;
  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!resp.ok) {
    return env.googleSpreadsheetTabName;
  }
  const json = (await resp.json()) as {
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  };
  const sheets = json.sheets || [];
  const byGid = sheets.find(
    (s) => String(s.properties?.sheetId ?? "") === String(env.googleSpreadsheetGid),
  );
  if (byGid?.properties?.title) {
    return byGid.properties.title;
  }
  return sheets[0]?.properties?.title || env.googleSpreadsheetTabName;
}

export async function syncRegistrationToGoogleSheet(
  data: SheetSyncRowData,
  overrideSpreadsheetId?: string | null,
): Promise<{
  synced: boolean;
  reason?: string;
  rowNumber?: number;
}> {
  const status = isGoogleConfigured();
  if (!status.configured) {
    return { synced: false, reason: status.reason };
  }

  const spreadsheetId = overrideSpreadsheetId || env.googleSpreadsheetId;
  if (!spreadsheetId) {
    return { synced: false, reason: "GOOGLE_SPREADSHEET_ID is not configured." };
  }

  try {
    const token = await getGoogleAccessToken(SHEETS_SCOPES);
    const tabName = await resolveSheetTabName(spreadsheetId, token);
    const quotedTab = `'${tabName.replace(/'/g, "''")}'`;

    // 1. Read existing rows (headers + data)
    const readUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId,
    )}/values/${encodeURIComponent(`${quotedTab}!A1:ZZ`)}`;
    const readResp = await fetch(readUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!readResp.ok) {
      const errText = await readResp.text().catch(() => "");
      return {
        synced: false,
        reason: `Google Sheets read failed (${readResp.status}): ${errText}`,
      };
    }

    const readJson = (await readResp.json()) as { values?: string[][] };
    const rows = readJson.values || [];
    const headerRow = rows[0] ? [...rows[0]] : [];
    const normalizedHeaders = headerRow.map(normalizeHeader);

    // 2. Ensure all required sync columns exist in header row without disturbing existing columns
    let headersUpdated = false;
    for (const colName of SHEET_SYNC_COLUMNS) {
      if (!normalizedHeaders.includes(normalizeHeader(colName))) {
        headerRow.push(colName);
        normalizedHeaders.push(normalizeHeader(colName));
        headersUpdated = true;
      }
    }

    if (headersUpdated) {
      const endCol = columnIndexToA1(headerRow.length - 1);
      const headerRange = `${quotedTab}!A1:${endCol}1`;
      const updateHeaderUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId,
      )}/values/${encodeURIComponent(headerRange)}?valueInputOption=USER_ENTERED`;
      const hdrResp = await fetch(updateHeaderUrl, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ values: [headerRow] }),
      });
      if (!hdrResp.ok) {
        const errText = await hdrResp.text().catch(() => "");
        return {
          synced: false,
          reason: `Failed to update Google Sheet headers (${hdrResp.status}): ${errText}`,
        };
      }
    }

    // 3. Locate target row: explicit sheetRowNumber > match by Student ID > match by Email
    let targetRowNumber = data.sheetRowNumber && data.sheetRowNumber >= 2 ? data.sheetRowNumber : null;
    const studentIdColIdx = normalizedHeaders.indexOf("student id");
    const emailColIdx = normalizedHeaders.findIndex(
      (h) => h === "email" || h === "email address",
    );

    if (!targetRowNumber) {
      for (let i = 1; i < rows.length; i++) {
        const row = rows[i] || [];
        if (
          studentIdColIdx >= 0 &&
          row[studentIdColIdx] &&
          row[studentIdColIdx].trim() === data.studentCode
        ) {
          targetRowNumber = i + 1;
          break;
        }
      }
    }

    if (!targetRowNumber && emailColIdx >= 0) {
      for (let i = rows.length - 1; i >= 1; i--) {
        const row = rows[i] || [];
        if ((row[emailColIdx] || "").trim().toLowerCase() === data.email.toLowerCase()) {
          targetRowNumber = i + 1;
          break;
        }
      }
    }

    const syncValuesByCol: Record<(typeof SHEET_SYNC_COLUMNS)[number], string> = {
      "Student ID": data.studentCode,
      "Registration Status": data.registrationStatus,
      "LMS Account Status": data.lmsAccountStatus,
      "Offer Letter Status": data.offerLetterStatus,
      "Offer Letter Drive URL": data.offerLetterDriveUrl || "",
      "Invoice Number": data.invoiceNumber || "",
      "Invoice Status": data.invoiceStatus,
      "Amount Paid":
        data.paidAmount !== undefined && data.paidAmount !== null ? String(data.paidAmount) : "",
      "Invoice Drive URL": data.invoiceDriveUrl || "",
      "Email Delivery Status": data.emailDeliveryStatus,
      "SMS Delivery Status": data.smsDeliveryStatus,
      "Enrollment Status": data.enrollmentStatus,
      "Registration Timestamp": data.registrationDate.toISOString(),
      "Last Updated": new Date().toISOString(),
    };

    if (targetRowNumber) {
      // Update only sync columns so existing student responses remain untouched
      const batchData = SHEET_SYNC_COLUMNS.map((colName) => {
        const idx = normalizedHeaders.indexOf(normalizeHeader(colName));
        const colLetter = columnIndexToA1(idx);
        return {
          range: `${quotedTab}!${colLetter}${targetRowNumber}`,
          values: [[syncValuesByCol[colName]]],
        };
      });

      const batchUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId,
      )}/values:batchUpdate`;
      const batchResp = await fetch(batchUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          valueInputOption: "USER_ENTERED",
          data: batchData,
        }),
      });

      if (!batchResp.ok) {
        const errText = await batchResp.text().catch(() => "");
        return {
          synced: false,
          reason: `Google Sheets batchUpdate failed (${batchResp.status}): ${errText}`,
        };
      }

      return { synced: true, rowNumber: targetRowNumber };
    }

    // 4. Registration did not originate from an existing sheet row (e.g. Admin-created) -> append row
    const newRow = headerRow.map((h) => {
      const norm = normalizeHeader(h);
      if (norm === "timestamp" || norm === "registration date") {
        return data.registrationDate.toISOString();
      }
      if (norm === "full name") return data.fullName;
      if (norm === "email" || norm === "email address") return data.email;
      if (norm === "mobile number" || norm === "phone") return data.mobileNumber || "";
      if (norm === "domain" || norm === "course name") return data.domainSelected;
      if (norm.startsWith("duration")) return data.courseDuration;

      for (const colName of SHEET_SYNC_COLUMNS) {
        if (normalizeHeader(colName) === norm) {
          return syncValuesByCol[colName];
        }
      }
      return "";
    });

    const appendUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId,
    )}/values/${encodeURIComponent(`${quotedTab}!A1`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;
    const appendResp = await fetch(appendUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ values: [newRow] }),
    });

    if (!appendResp.ok) {
      const errText = await appendResp.text().catch(() => "");
      return {
        synced: false,
        reason: `Google Sheets append failed (${appendResp.status}): ${errText}`,
      };
    }

    const appendJson = (await appendResp.json()) as {
      updates?: { updatedRange?: string };
    };
    const match = appendJson.updates?.updatedRange?.match(/![A-Z]+(\d+)/);
    const appendedRow = match ? Number(match[1]) : rows.length + 1;
    return { synced: true, rowNumber: appendedRow };
  } catch (err) {
    return {
      synced: false,
      reason: err instanceof Error ? err.message : "Unknown Google Sheets error",
    };
  }
}

export async function readSheetFormRows(overrideSpreadsheetId?: string | null): Promise<{
  ok: boolean;
  reason?: string;
  rows: Array<{
    rowNumber: number;
    fields: Record<string, string>;
    existingStudentId?: string;
  }>;
}> {
  const status = isGoogleConfigured();
  if (!status.configured) {
    return { ok: false, reason: status.reason, rows: [] };
  }

  const spreadsheetId = overrideSpreadsheetId || env.googleSpreadsheetId;
  if (!spreadsheetId) {
    return { ok: false, reason: "GOOGLE_SPREADSHEET_ID is not configured.", rows: [] };
  }

  try {
    const token = await getGoogleAccessToken(SHEETS_SCOPES);
    const tabName = await resolveSheetTabName(spreadsheetId, token);
    const quotedTab = `'${tabName.replace(/'/g, "''")}'`;

    const readUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId,
    )}/values/${encodeURIComponent(`${quotedTab}!A1:ZZ`)}`;
    const readResp = await fetch(readUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!readResp.ok) {
      const errText = await readResp.text().catch(() => "");
      return {
        ok: false,
        reason: `Google Sheets read failed (${readResp.status}): ${errText}`,
        rows: [],
      };
    }

    const readJson = (await readResp.json()) as { values?: string[][] };
    const values = readJson.values || [];
    if (values.length < 2) {
      return { ok: true, rows: [] };
    }

    const headers = values[0] || [];
    const studentIdIdx = headers.findIndex((h) => normalizeHeader(h) === "student id");

    const parsedRows: Array<{
      rowNumber: number;
      fields: Record<string, string>;
      existingStudentId?: string;
    }> = [];

    for (let i = 1; i < values.length; i++) {
      const row = values[i] || [];
      const hasAnyValue = row.some((cell) => String(cell || "").trim() !== "");
      if (!hasAnyValue) continue;

      const fields: Record<string, string> = {};
      for (let c = 0; c < headers.length; c++) {
        const header = String(headers[c] || "").trim();
        if (header && row[c] !== undefined && String(row[c]).trim() !== "") {
          fields[header] = String(row[c]).trim();
        }
      }

      const existingStudentId =
        studentIdIdx >= 0 && row[studentIdIdx] ? String(row[studentIdIdx]).trim() : undefined;

      parsedRows.push({
        rowNumber: i + 1,
        fields,
        existingStudentId,
      });
    }

    return { ok: true, rows: parsedRows };
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : "Unknown Google Sheets read error",
      rows: [],
    };
  }
}
