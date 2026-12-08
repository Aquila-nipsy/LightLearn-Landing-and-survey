# Light Learn Survey Backend Setup

The frontend posts to `js/form.js` using the deployed Google Apps Script `/exec` URL.

## Required Apps Script doPost handler

Replace the deployed Apps Script handler with this version, then create a **new deployment** or deploy a new version of the existing project:

```javascript
const SHEET_NAME = "Website Survey Responses";

function doPost(e) {
  const lock = LockService.getScriptLock();
  let lockAcquired = false;

  try {
    lock.waitLock(10000);
    lockAcquired = true;

    if (!e || !e.postData || !e.postData.contents) {
      return errorResponse("INVALID_REQUEST", "No submission data was received.");
    }

    let data;
    try {
      data = JSON.parse(e.postData.contents);
    } catch (_) {
      return errorResponse("INVALID_JSON", "Invalid JSON payload.");
    }

    const validationError = validateSubmission(data);
    if (validationError) return errorResponse(validationError.code, validationError.message);

    data.submissionId = data.submissionId.trim();
    data.email = data.email.trim().toLowerCase();

    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = spreadsheet.getSheetByName(SHEET_NAME);
    if (!sheet) sheet = spreadsheet.insertSheet(SHEET_NAME);

    const headers = [
      "submissionId", "submittedAt", "email", "courses", "coursesOther",
      "learningStyle", "learningStyleOther", "weeklyTime", "preferredLanguage",
      "preferredLanguageOther", "challenges", "challengeOther", "fieldOfStudy",
      "perceivedHelpfulness", "platforms", "platformOther", "nationality", "gender"
    ];

    if (sheet.getLastRow() === 0) sheet.appendRow(headers);

    const lastRow = sheet.getLastRow();

    if (lastRow >= 2) {
      const existingSubmissions = sheet.getRange(2, 1, lastRow - 1, 3).getValues();

      for (const row of existingSubmissions) {
        const existingSubmissionId = String(row[0] || "").trim();

        if (existingSubmissionId === data.submissionId) {
          const existingEmail = String(row[2] || "").trim().toLowerCase();

          if (existingEmail === data.email) {
            return successResponse(data.submissionId);
          }

          return errorResponse("SUBMISSION_ID_CONFLICT", "This submission ID is already associated with another email address.");
        }
      }

      const emailAlreadySubmitted = existingSubmissions.some(row => {
        const existingSubmissionId = String(row[0] || "").trim();
        const existingEmail = String(row[2] || "").trim().toLowerCase();
        return existingSubmissionId !== data.submissionId && existingEmail === data.email;
      });

      if (emailAlreadySubmitted) {
        return errorResponse("EMAIL_ALREADY_SUBMITTED", "This email address has already submitted a response.");
      }
    }

    sheet.appendRow([
      data.submissionId,
      data.submittedAt || "",
      data.email,
      normalizeArray(data.courses).join("; "),
      cleanText(data.coursesOther),
      normalizeArray(data.learningStyle).join("; "),
      cleanText(data.learningStyleOther),
      cleanText(data.weeklyTime),
      cleanText(data.preferredLanguage),
      cleanText(data.preferredLanguageOther),
      normalizeArray(data.challenges).join("; "),
      cleanText(data.challengeOther),
      cleanText(data.fieldOfStudy),
      cleanText(data.perceivedHelpfulness),
      normalizeArray(data.platforms).join("; "),
      cleanText(data.platformOther),
      cleanText(data.nationality),
      cleanText(data.gender)
    ]);

    if (!submissionIdExists(sheet, data.submissionId)) {
      return errorResponse("SAVE_NOT_VERIFIED", "The submission could not be verified in the spreadsheet.");
    }

    return successResponse(data.submissionId);
  } catch (error) {
    return errorResponse("SERVER_ERROR", error && error.message ? error.message : "An unexpected server error occurred.");
  } finally {
    if (lockAcquired) {
      try { lock.releaseLock(); } catch (_) {}
    }
  }
}

function successResponse(submissionId) {
  return ContentService.createTextOutput(JSON.stringify({
    success: true,
    submissionId: submissionId
  })).setMimeType(ContentService.MimeType.JSON);
}

function errorResponse(code, message) {
  return ContentService.createTextOutput(JSON.stringify({
    success: false,
    code: code,
    error: message
  })).setMimeType(ContentService.MimeType.JSON);
}

function validateSubmission(data) {
  if (!data || typeof data !== "object") {
    return { code: "INVALID_SUBMISSION", message: "Invalid submission object." };
  }
  if (typeof data.submissionId !== "string" || data.submissionId.trim() === "") {
    return { code: "INVALID_SUBMISSION_ID", message: "A valid submissionId is required." };
  }
  if (typeof data.email !== "string" || data.email.trim() === "" || !isValidEmail(data.email.trim())) {
    return { code: "INVALID_EMAIL", message: "A valid email is required." };
  }
  if (!Array.isArray(data.courses)) {
    return { code: "INVALID_COURSES", message: "courses must be an array." };
  }
  if (!isValidStringArray(data.courses)) {
    return { code: "INVALID_COURSES", message: "courses must contain only non-empty text values." };
  }
  if (normalizeArray(data.courses).length < 2) {
    return { code: "INVALID_COURSES", message: "courses must contain at least two selections." };
  }
  if (typeof data.preferredLanguage !== "string" || data.preferredLanguage.trim() === "") {
    return { code: "INVALID_PREFERRED_LANGUAGE", message: "preferredLanguage is required." };
  }

  const optionalArrayFields = ["learningStyle", "challenges", "platforms"];
  for (const fieldName of optionalArrayFields) {
    const value = data[fieldName];
    if (value !== undefined && value !== null && !Array.isArray(value)) {
      return { code: "INVALID_ARRAY", message: `${fieldName} must be an array when provided.` };
    }
    if (value !== undefined && value !== null && !isValidStringArray(value)) {
      return { code: "INVALID_ARRAY", message: `${fieldName} must contain only non-empty text values.` };
    }
  }

  return null;
}

function isValidStringArray(values) {
  if (!Array.isArray(values)) return false;
  return values.every(value => typeof value === "string" && value.trim() !== "");
}

function normalizeArray(values) {
  if (!Array.isArray(values)) return [];
  return values.filter(value => typeof value === "string")
    .map(value => value.trim())
    .filter(value => value !== "");
}

function cleanText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function submissionIdExists(sheet, submissionId) {
  if (sheet.getLastRow() < 2) return false;
  const existingIds = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
  return existingIds.some(row => String(row[0] || "").trim() === submissionId);
}
```

## Deployment requirement

1. Save the Apps Script code.
2. Deploy it as a **Web app**.
3. Execute the app as yourself.
4. Set access to **Anyone**.
5. Deploy a **new version** after changing the script.
6. Confirm the deployed `/exec` URL matches the URL in `js/form.js`.

## CORS behavior

The frontend sends `text/plain;charset=utf-8`, which avoids a JSON preflight request. Google Apps Script redirects POST requests; the browser follows the redirect. The frontend accepts success only after:

- the HTTP response is successful;
- the response contains valid JSON; and
- `success` equals `true`.

A network or HTML response leaves the form and answers intact. The submissionId and normalized email checks protect duplicate records. If CORS prevents reading Google's redirected JSON, a same-origin backend proxy is still required for reliable confirmation.

## Testing

1. Serve the project locally, for example: `python -m http.server 5500`.
2. Open `http://localhost:5500/pages/form.html`.
3. Complete both steps and review the answers.
4. Submit once and confirm one row appears in the Google Sheet.
5. Test a network failure or temporarily disable the endpoint, then confirm the form does not show success and answers remain available.
