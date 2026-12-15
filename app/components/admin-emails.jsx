import { useEffect, useState } from "react";
import { Form, useRevalidator } from "react-router";
import { BUTTON_LINKS, EMAIL_TEMPLATES, renderEmail } from "../services/email-templates";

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
const field = { boxSizing: "border-box", backgroundColor: "#0F172A", color: "#F8FAFC", border: "1px solid #475569", borderRadius: "8px", padding: "9px 12px", fontSize: "13px" };
const cell = { padding: "12px 16px", verticalAlign: "top" };
const when = (value) => (value ? new Date(value).toLocaleString() : "");

const label = { display: "block", fontSize: "13px", fontWeight: "600", color: "#CBD5E1", margin: "14px 0 6px" };

function Composer({ audiences, audienceCounts, broadcast, result, pendingAction }) {
  const [draft, setDraft] = useState({
    audience: "free",
    subject: "",
    heading: "",
    message: "",
    buttonLink: "app",
    buttonLabel: BUTTON_LINKS.app.label,
    buttonUrl: "",
  });
  const set = (changes) => setDraft((current) => ({ ...current, ...changes }));
  const revalidator = useRevalidator();

  // Refresh the progress while the email is going out.
  useEffect(() => {
    if (!broadcast?.running) return undefined;
    const timer = setInterval(() => revalidator.revalidate(), 3000);
    return () => clearInterval(timer);
  }, [broadcast?.running, revalidator]);

  const buttonLink = draft.buttonLink === "custom" ? draft.buttonUrl : draft.buttonLink === "none" ? "" : draft.buttonLink;
  const preview = renderEmail("broadcast", {
    shopDomain: "your-store.myshopify.com",
    subject: draft.subject || "Your subject",
    heading: draft.heading,
    message: draft.message || "Your message appears here. Leave a blank line to start a new paragraph.",
    buttonLabel: draft.buttonLabel,
    buttonLink: buttonLink || "",
    unsubscribeUrl: "#",
  }).html;
  const recipients = audienceCounts[draft.audience] || 0;
  const busy = Boolean(pendingAction) || Boolean(broadcast?.running);
  const fields = Object.entries(draft).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />);

  return (
    <div style={panel}>
      <h2 style={heading}>Send an email to your stores</h2>
      <p style={hint}>
        For offers and news. Each email names the store it goes to and has an unsubscribe link; stores that unsubscribed are left out.
        It goes to the contact email of each store, one at a time.
      </p>
      <div style={{ display: "flex", gap: "24px", flexWrap: "wrap", alignItems: "flex-start" }}>
        <div style={{ flex: "1 1 320px", maxWidth: "460px" }}>
          <label style={{ ...label, marginTop: 0 }} htmlFor="cs-audience">Send to</label>
          <select id="cs-audience" value={draft.audience} onChange={(e) => set({ audience: e.target.value })} style={{ ...field, width: "100%" }}>
            {Object.entries(audiences).map(([key, name]) => (
              <option key={key} value={key}>
                {name} ({audienceCounts[key] || 0})
              </option>
            ))}
          </select>

          <label style={label} htmlFor="cs-subject">Subject</label>
          <input id="cs-subject" value={draft.subject} maxLength={150} onChange={(e) => set({ subject: e.target.value })} style={{ ...field, width: "100%" }} />

          <label style={label} htmlFor="cs-heading">Heading (optional, the subject is used if empty)</label>
          <input id="cs-heading" value={draft.heading} maxLength={150} onChange={(e) => set({ heading: e.target.value })} style={{ ...field, width: "100%" }} />

          <label style={label} htmlFor="cs-message">Message</label>
          <textarea
            id="cs-message"
            rows={8}
            value={draft.message}
            maxLength={5000}
            onChange={(e) => set({ message: e.target.value })}
            style={{ ...field, width: "100%", resize: "vertical", lineHeight: 1.5, fontFamily: "inherit" }}
          />

          <label style={label} htmlFor="cs-button">Button</label>
          <div style={{ display: "flex", gap: "8px" }}>
            <select
              id="cs-button"
              value={draft.buttonLink}
              onChange={(e) => {
                const link = e.target.value;
                set({ buttonLink: link, buttonLabel: BUTTON_LINKS[link]?.label || (link === "none" ? "" : draft.buttonLabel) });
              }}
              style={{ ...field, flex: "1 1 50%", minWidth: 0 }}
            >
              {Object.entries(BUTTON_LINKS).map(([key, link]) => (
                <option key={key} value={key}>
                  {link.label} (in their admin)
                </option>
              ))}
              <option value="custom">Link to a web address</option>
              <option value="none">No button</option>
            </select>
            {draft.buttonLink !== "none" && (
              <input
                aria-label="Button text"
                value={draft.buttonLabel}
                maxLength={40}
                onChange={(e) => set({ buttonLabel: e.target.value })}
                style={{ ...field, flex: "1 1 50%", minWidth: 0 }}
              />
            )}
          </div>
          {draft.buttonLink === "custom" && (
            <input
              aria-label="Button web address"
              placeholder="https://"
              value={draft.buttonUrl}
              onChange={(e) => set({ buttonUrl: e.target.value })}
              style={{ ...field, width: "100%", marginTop: "8px" }}
            />
          )}

          <Form method="post" style={{ display: "flex", gap: "8px", marginTop: "20px" }}>
            <input type="hidden" name="actionType" value="sendBroadcastTest" />
            {fields}
            <input type="email" name="testEmail" required aria-label="Email address for the test" placeholder="your@email.com" style={{ ...field, flex: 1, minWidth: 0 }} />
            <button type="submit" disabled={busy} style={{ ...field, backgroundColor: "#334155", fontWeight: "600", cursor: "pointer" }}>
              {pendingAction === "sendBroadcastTest" ? "Sending…" : "Send test"}
            </button>
          </Form>

          <Form method="post" style={{ marginTop: "10px" }}>
            <input type="hidden" name="actionType" value="sendBroadcast" />
            {fields}
            <button
              type="submit"
              disabled={busy || recipients === 0}
              onClick={(e) => {
                if (!window.confirm(`Send "${draft.subject}" to ${recipients} store(s)? This can't be undone.`)) e.preventDefault();
              }}
              style={{
                ...field,
                width: "100%",
                padding: "12px",
                border: "none",
                backgroundColor: busy || recipients === 0 ? "#334155" : "#10B981",
                color: "#FFFFFF",
                fontSize: "14px",
                fontWeight: "700",
                cursor: busy || recipients === 0 ? "not-allowed" : "pointer",
              }}
            >
              {pendingAction === "sendBroadcast" ? "Starting…" : `Send to ${recipients} store(s)`}
            </button>
          </Form>

          {result?.message && <div style={{ marginTop: "10px", fontSize: "13px", color: "#34D399" }}>{result.message}</div>}
          {result?.error && <div style={{ marginTop: "10px", fontSize: "13px", color: "#F87171" }}>{result.error}</div>}
          {broadcast && (
            <div style={{ marginTop: "12px", padding: "12px", border: "1px solid #334155", borderRadius: "8px", fontSize: "13px", color: "#CBD5E1" }}>
              <strong style={{ color: "#F8FAFC" }}>{broadcast.running ? "Sending" : "Last email"}: {broadcast.subject}</strong>
              <div style={{ marginTop: "4px" }}>
                {broadcast.audience}: {broadcast.sent} sent
                {broadcast.failed > 0 && <span style={{ color: "#F87171" }}>, {broadcast.failed} failed</span>} of {broadcast.total}
                {broadcast.running ? "…" : ""}
              </div>
            </div>
          )}
        </div>

        <div style={{ flex: "2 1 420px", minWidth: 0 }}>
          <iframe
            title="Preview of your email"
            srcDoc={preview}
            sandbox=""
            style={{ width: "100%", maxWidth: "640px", height: "620px", border: "1px solid #334155", backgroundColor: "#EFEFEF" }}
          />
        </div>
      </div>
    </div>
  );
}

export default function AdminEmails({
  emailLogs,
  emailFrom,
  bounceTracking,
  result,
  pendingAction,
  audiences = {},
  audienceCounts = {},
  broadcast = null,
  broadcastResult,
}) {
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
      <Composer audiences={audiences} audienceCounts={audienceCounts} broadcast={broadcast} result={broadcastResult} pendingAction={pendingAction} />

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
