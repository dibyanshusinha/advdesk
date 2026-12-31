/** AdvDesk's logo, a desk and an advocate's tie, and its name. public/favicon.svg is the same drawing, narrower for the tab. */
export const Logo = () => (
  <>
    <svg
      className="logo"
      viewBox="15 35 170 110"
      fill="none"
      strokeWidth="7.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <g stroke="var(--ink)">
        <path d="M20 95H72M35 115V107H55" />
        <path d="M180 95H128M165 115V107H145" />
      </g>
      <g stroke="var(--blue)">
        <path d="M90 40H110L105 55H95Z" />
        <path d="M95 62H105L116 120 100 140 84 120Z" />
      </g>
    </svg>
    <b>AdvDesk</b>
  </>
);
