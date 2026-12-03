import { useState } from "react";
import { Form } from "react-router";
import { EMAIL_TEMPLATES } from "../services/email-templates";

const STATUS = {
  Failed: "#F87171",
  Bounced: "#F87171",
  "Marked as spam": "#F87171",
  Clicked: "#34D399",
  Opened: "#34D399",
  Delivered: "#60A5FA",
  Sent: "#94A3B8",
};

export function emailStatus(log) {
  if (log.error) return "Failed";
  if (log.complainedAt) return "Marked as spam";
  if (log.clickedAt) return "Clicked";
  if (log.openedAt) return "Opened";
  if (log.bouncedAt) return "Bounced";
  if (log.deliveredAt) return "Delivered";
  return "Sent";
}

const panel = { backgroundColor: "#1E293B", border: "1px solid #334155", borderRadius: "16px", padding: "24px", marginBottom: "24px" };
const heading = { fontSize: "18px", fontWeight: "700", margin: "0 0 4px 0", color: "#FFFFFF" };
const hint = { fontSize: "13px", color: "#94A3B8", margin: "0 0 20px 0", lineHeight: 1.6 };
const field = { backgroundColor: "#0F172A", color: "#F8FAFC", border: "1px solid #475569", borderRadius: "8px", padding: "9px 12px", fontSize: "13px" };
const cell = { padding: "12px 16px", verticalAlign: "top" };
const when = (value) => (value ? new Date(value).toLocaleString() : "");

export default function AdminEmails({ emailLogs, emailFrom, bounceTracking, result, pendingAction }) {
  const [template, setTemplate] = useState("capWarning");
  const [width, setWidth] = useState(640);
  const [status, setStatus] = useState("All");

  const counts = {};
  emailLogs.forEach((log) => {
    const key = emailStatus(log);
    counts[key] = (counts[key] || 0) + 1;
  });
  const shown = emailLogs.filter((log) => status === "All" || emailStatus(log) === status);

  return (
    <>
      <div style={panel}>
        <h2 style={heading}>Email designs</h2>
        <p style={hint}>
          Emails are sent from <strong style={{ color: "#F8FAFC" }}>{emailFrom.name}</strong> ({emailFrom.address}). Previews use sample
          numbers.
        </p>
        <div style={{ display: "flex", gap: "24px", flexWrap: "wrap", alignItems: "flex-start" }}>
          <div style={{ flex: "1 1 240px", maxWidth: "320px", display: "flex", flexDirection: "column", gap: "6px" }}>
            {Object.entries(EMAIL_TEMPLATES).map(([key, t]) => (
              <button
                key={key}
                type="button"
                aria-pressed={template === key}
                onClick={() => setTemplate(key)}
                style={{
                  textAlign: "left",
                  padding: "11px 14px",
                  borderRadius: "8px",
                  border: "1px solid",
                  borderColor: template === key ? "#60A5FA" : "#334155",
                  backgroundColor: template === key ? "#1D4ED8" : "#0F172A",
                  color: "#F8FAFC",
                  fontSize: "14px",
                  fontWeight: "600",
                  cursor: "pointer",
                }}
              >
                {t.name}
              </button>
            ))}
            <p style={{ ...hint, margin: "10px 0" }}>{EMAIL_TEMPLATES[template].when}</p>
            <Form method="post" style={{ display: "flex", gap: "8px" }}>
              <input type="hidden" name="actionType" value="sendSampleEmail" />
              <input type="hidden" name="template" value={template} />
              <input
                type="email"
                name="testEmail"
                required
                aria-label="Email address for the test"
                placeholder="your@email.com"
                style={{ ...field, flex: 1, minWidth: 0 }}
              />
              <button type="submit" disabled={Boolean(pendingAction)} style={{ ...field, backgroundColor: "#334155", fontWeight: "600", cursor: "pointer" }}>
                {pendingAction === "sendSampleEmail" ? "Sending…" : "Send test"}
              </button>
            </Form>
            {result?.message && <div style={{ fontSize: "13px", color: "#34D399" }}>{result.message}</div>}
            {result?.error && <div style={{ fontSize: "13px", color: "#F87171" }}>{result.error}</div>}
          </div>
          <div style={{ flex: "3 1 480px", minWidth: 0 }}>
            <div style={{ display: "flex", gap: "8px", marginBottom: "10px" }}>
              {[
                ["Desktop", 640],
                ["Phone", 375],
              ].map(([label, value]) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={width === value}
                  onClick={() => setWidth(value)}
                  style={{ ...field, backgroundColor: width === value ? "#1D4ED8" : "#0F172A", cursor: "pointer" }}
                >
                  {label}
                </button>
              ))}
            </div>
            <iframe
              title={`Preview: ${EMAIL_TEMPLATES[template].name}`}
              src={`/super-admin/email-preview/${template}`}
              sandbox=""
              style={{ width: "100%", maxWidth: `${width}px`, height: "680px", border: "1px solid #334155", backgroundColor: "#EFEFEF" }}
            />
          </div>
        </div>
      </div>

      <div style={panel}>
        <h2 style={heading}>Delivery log</h2>
        <p style={hint}>
          The last {emailLogs.length} emails. Opens are approximate: some mail apps load images automatically, and others block them.
          {!bounceTracking && (
            <>
              <br />
              <span style={{ color: "#FBBF24" }}>
                Bounces, clicks and deliveries are not tracked yet. Set ZEPTOMAIL_WEBHOOK_SECRET on the server and add the webhook in
                ZeptoMail.
              </span>
            </>
          )}
        </p>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "16px" }}>
          {["All", ...Object.keys(STATUS).filter((key) => counts[key])].map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={status === key}
              onClick={() => setStatus(key)}
              style={{ ...field, backgroundColor: status === key ? "#1D4ED8" : "#0F172A", cursor: "pointer" }}
            >
              {key} ({key === "All" ? emailLogs.length : counts[key]})
            </button>
          ))}
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "13px" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid #334155", color: "#94A3B8" }}>
                <th style={cell}>Status</th>
                <th style={cell}>Sent to</th>
                <th style={cell}>Email</th>
                <th style={cell}>Sent</th>
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 && (
                <tr>
                  <td colSpan="4" style={{ padding: "32px", textAlign: "center", color: "#94A3B8" }}>
                    No emails yet. Emails sent from now on appear here.
                  </td>
                </tr>
              )}
              {shown.map((log) => {
                const label = emailStatus(log);
                const detail =
                  log.error ||
                  (label === "Bounced" && log.bounceReason) ||
                  (log.openedAt && `First opened ${when(log.openedAt)}${log.openCount > 1 ? `, ${log.openCount} times` : ""}`);
                return (
                  <tr key={log.id} style={{ borderBottom: "1px solid #334155" }}>
                    <td style={{ ...cell, maxWidth: "280px" }}>
                      <strong style={{ color: STATUS[label] }}>{label}</strong>
                      {detail && <div style={{ color: "#94A3B8", marginTop: "3px", overflowWrap: "anywhere" }}>{detail}</div>}
                    </td>
                    <td style={cell}>
                      {log.recipient}
                      <div style={{ color: "#94A3B8", marginTop: "3px" }}>{log.shopDomain}</div>
                    </td>
                    <td style={cell}>{log.subject}</td>
                    <td style={{ ...cell, whiteSpace: "nowrap", color: "#94A3B8" }}>{when(log.sentAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
