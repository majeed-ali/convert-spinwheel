import { TextField } from "@shopify/polaris";
import { MATCH_STORE, WHEEL_DESIGNS } from "../services/wheel-designs";

const HEX = /^#[0-9a-f]{6}$/i;

export function ColorField({ label, value, onChange, disabled, helpText }) {
  return (
    <TextField
      label={label}
      value={value || ""}
      onChange={onChange}
      disabled={disabled}
      helpText={helpText}
      autoComplete="off"
      prefix={
        <input
          type="color"
          aria-label={`Pick a color: ${label}`}
          value={HEX.test(value) ? value : "#000000"}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          disabled={disabled}
          style={{ display: "block", width: "24px", height: "24px", padding: 0, border: "none", background: "none", cursor: "pointer" }}
        />
      }
    />
  );
}

function Tile({ name, selected, onClick, children, background }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      style={{
        padding: 0,
        border: "none",
        background: "none",
        font: "inherit",
        textAlign: "left",
        cursor: "pointer",
      }}
    >
      <span
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "10px",
          height: "84px",
          background,
          border: "1px solid #C9C9C9",
          outline: selected ? "3px solid #005BD3" : "none",
          outlineOffset: "2px",
        }}
      >
        {children}
      </span>
      <span style={{ display: "block", marginTop: "8px", fontWeight: selected ? 650 : 450 }}>{name}</span>
    </button>
  );
}

export function DesignPicker({ value, onChange }) {
  return (
    <div style={{ display: "grid", gap: "16px", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))" }}>
      <Tile name="Match my store" selected={value === MATCH_STORE} onClick={() => onChange(MATCH_STORE, {})} background="#FFFFFF">
        <span style={{ fontSize: "13px", color: "#303030", textAlign: "center", padding: "0 8px" }}>Uses your theme's colors and fonts</span>
      </Tile>
      {Object.entries(WHEEL_DESIGNS).map(([key, { name, colors, slices }]) => {
        const wedges = Array.from({ length: 6 }, (_, i) => `${slices[i % slices.length]} ${i * 60}deg ${(i + 1) * 60}deg`);
        return (
          <Tile key={key} name={name} selected={value === key} onClick={() => onChange(key, colors)} background={colors.backgroundColor}>
            <span
              style={{
                width: "52px",
                height: "52px",
                borderRadius: "50%",
                border: `2px solid ${colors.rimColor}`,
                background: `conic-gradient(${wedges.join(",")})`,
              }}
            />
            <span style={{ width: "36px", height: "12px", background: colors.primaryColor }} />
          </Tile>
        );
      })}
    </div>
  );
}
