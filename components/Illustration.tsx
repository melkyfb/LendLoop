import { useId } from "react";
import type { Tool } from "@/app/model";

// Side elevations drawn on a shared 220 × 150 plate. Unknown names get a category symbol.
const palette = {
  power_tools: ["#f6e4ac", "#eab447"],
  garden: ["#d6e6ce", "#80ae78"],
  kitchen: ["#f5d9c9", "#e58d65"],
  camping: ["#d4e5e9", "#7fb3bc"],
  other: ["#e4dff0", "#afa4cd"],
};
export function Illustration({ tool }: { tool: Tool }) {
  const [paper, accent] = palette[tool.category];
  const id = useId(),
    shade = "url(#" + id + ")",
    ink = "#173f34",
    light = "#fff9e5";
  const name = tool.name.toLowerCase();
  return (
    <div
      className="illustration"
      style={{ background: paper }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 220 150"
        fill={light}
        stroke={ink}
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <defs>
          <pattern id={id} width="4" height="4" patternUnits="userSpaceOnUse">
            <path d="M-1 1L1-1M0 4L4 0M3 5L5 3" strokeWidth="1.2" />
          </pattern>
        </defs>
        <ellipse
          cx="111"
          cy="130"
          rx="65"
          ry="4"
          fill={ink}
          stroke="none"
          opacity=".13"
        />
        {/sander/.test(name) ? (
          <g>
            <path d="M132 72L178 63Q193 64 189 91L138 89Z" fill={shade} />
            <path
              d="M66 38Q62 16 102 16Q138 18 137 34L130 46L137 87L147 98V112H55V99L67 88L74 45Z"
              fill={accent}
            />
            <path
              d="M66 38Q94 27 134 38L130 45H74ZM69 78H136L137 87H67Z"
              fill={ink}
            />
            <path
              d="M67 88H137M55 99H147M80 53H93M79 58H92M78 63H91M110 53H124M110 58H125M110 63H126"
              fill="none"
            />
            <rect x="46" y="112" width="111" height="13" rx="4" fill={shade} />
          </g>
        ) : /shovel/.test(name) ? (
          <g transform="rotate(54 110 76)">
            <path
              d="M105 41V13L89-9Q88-18 95-18H125Q133-18 131-9L115 13V41Z"
              fill={accent}
            />
            <path d="M110 7L98-10H122Z" fill={paper} />
            <rect x="105" y="28" width="10" height="92" rx="2" />
            <path
              d="M104 89H116L118 109H143Q150 151 110 168Q70 151 77 109H102Z"
              fill={accent}
            />
            <path d="M78 111Q79 148 110 168Q95 145 97 111Z" fill={shade} />
            <path d="M102 109L110 141L118 109M105 96H115" />
          </g>
        ) : /dutch oven/.test(name) ? (
          <g>
            <path
              d="M58 68H30V77Q31 84 63 84M159 68H190V77Q188 84 157 84"
              fill={ink}
            />
            <path
              d="M51 66H169L161 112Q159 123 146 123H74Q61 123 59 112Z"
              fill={accent}
            />
            <path d="M51 66H69Q63 116 83 123H74Q61 123 59 112Z" fill={shade} />
            <path d="M103 42L97 31Q110 25 123 31L117 42" fill={ink} />
            <path d="M47 64Q56 40 110 40T173 64Z" fill={accent} />
            <path
              d="M58 57H162M69 50H151M55 72H165M82 116H144"
              fill="none"
              strokeWidth="1.5"
            />
          </g>
        ) : /stove/.test(name) ? (
          <g>
            <rect x="49" y="23" width="122" height="63" rx="5" fill={accent} />
            <path d="M49 36L29 92H49ZM171 36L191 92H171Z" fill={shade} />
            <path d="M49 81L29 100H191L171 81Z" />
            <rect x="29" y="100" width="162" height="23" rx="4" fill={accent} />
            {[70, 150].map((x) => (
              <g key={x}>
                <ellipse cx={x} cy={90} rx={25} ry={5} fill={ink} />
                <circle cx={x} cy={111} r={7} />
                <path d={`M${x} 106v4m-14-24h28`} />
              </g>
            ))}
            <path d="M59 31H161M38 123V128H54V123M166 123V128H182V123" />
          </g>
        ) : /ladder/.test(name) ? (
          <g>
            <path
              d="M115 20H133L167 128H155ZM89 20H102L138 128H126Z"
              fill={shade}
            />
            <path
              d="M88 21H100L64 128H52ZM125 21H137L101 128H89Z"
              fill={accent}
            />
            {[0, 1, 2, 3, 4].map((i) => (
              <rect
                key={i}
                x={85 - i * 6}
                y={36 + i * 18}
                width={40}
                height={6}
              />
            ))}
            <rect x="84" y="16" width="56" height="12" rx="4" fill={accent} />
          </g>
        ) : tool.category === "power_tools" ? (
          <g>
            <path d="M96 51L105 75H119V50Z" fill={ink} />
            <path
              d="M88 45L95 89L88 104L114 113L130 103L121 66L142 53Z"
              fill={accent}
            />
            <path d="M99 65L105 96H120L113 65Z" fill={shade} />
            <path d="M87 98H130L139 107H80Z" />
            <rect x="76" y="106" width="68" height="21" rx="4" fill={ink} />
            <rect x="81" y="109" width="58" height="11" rx="2" fill={accent} />
            <path d="M89 114H101M117 112V116M122 112V116M127 112V116" />
            <path d="M35 39H72M35 43H72M30 41H38" />
            <path d="M57 32L77 26V56L57 50Z" fill={shade} />
            <rect x="72" y="22" width="25" height="38" rx="4" fill={ink} />
            <path
              d="M78 27V33M83 27V33M88 27V33M78 49V55M83 49V55M88 49V55"
              stroke={light}
              strokeWidth="1.4"
            />
            <rect x="94" y="20" width="68" height="43" rx="10" fill={accent} />
            <path d="M151 21Q170 22 168 41Q170 59 151 62Z" fill={shade} />
            <path d="M103 32H126L131 48H103ZM137 31H147M138 36H148M139 41H149M140 46H150M105 54H128" />
            <path d="M110 37H120M111 42H121" strokeWidth="1.5" />
          </g>
        ) : tool.category === "garden" ? (
          <g transform="rotate(15 110 73)">
            <path d="M113 66Q134 32 174 7Q161 43 121 69Z" />
            <path d="M105 68Q119 19 155 2Q138 27 128 66L116 75Z" fill={shade} />
            <path
              d="M112 72Q98 86 75 86Q45 90 26 113L36 121Q57 101 81 101Q106 99 122 78Z"
              fill={accent}
            />
            <path
              d="M106 70Q84 98 83 133Q87 144 98 137Q99 108 122 79Z"
              fill={accent}
            />
            <path
              d="M92 84L98 95M90 101L105 108M39 113Q62 93 81 94M94 113L89 132"
              fill="none"
              strokeWidth="1.6"
            />
            <circle cx="116" cy="70" r="12" />
            <circle cx="116" cy="70" r="5" fill={ink} />
          </g>
        ) : tool.category === "kitchen" ? (
          <g>
            <path
              d="M78 38H106L92 112H148Q158 113 158 126H64Q59 118 71 111Z"
              fill={accent}
            />
            <path d="M83 50H102L91 112H77Z" fill={shade} />
            <path
              d="M130 48V83M114 79Q116 47 130 59Q144 47 147 79M123 78L130 58L138 78"
              fill="none"
            />
            <rect x="121" y="38" width="18" height="16" rx="3" fill={ink} />
            <path d="M147 76H164Q178 78 165 92L151 98" fill="none" />
            <path d="M99 72H161Q159 104 141 111H120Q101 104 99 72Z" />
            <path
              d="M100 75H113Q115 102 127 111H120Q104 106 100 75Z"
              fill={shade}
            />
            <path d="M97 72H163M72 118H142M147 81L144 92" fill="none" />
            <rect x="61" y="18" width="97" height="29" rx="14" fill={accent} />
            <path d="M62 34H157M79 27H94M67 24L68 40" />
            <circle cx="87" cy="34" r="5" fill={ink} />
          </g>
        ) : tool.category === "camping" ? (
          <g>
            <path d="M26 109L86 26L147 118Z" fill={light} />
            <path
              d="M86 26Q121 43 151 38L199 105L147 118Q110 74 86 26Z"
              fill={accent}
            />
            <path
              d="M86 26Q125 66 172 113L147 118Q105 67 86 26Z"
              fill={shade}
            />
            <path d="M48 111L86 47L122 116Z" fill={ink} />
            <path d="M48 111L86 47Q85 92 48 111Z" fill={accent} />
            <path d="M86 47Q94 78 122 116L111 76Z" fill={accent} />
            <path
              d="M25 109L18 119M147 118L154 126M198 105L204 112M80 31L91 19M93 29L81 18M151 38L202 91M86 26L17 94M156 105L192 98"
              fill="none"
              strokeWidth="1.6"
            />
          </g>
        ) : (
          <g>
            <path
              d="M88 42V16Q89 10 94 10H128Q134 10 134 17V42H125V20H97V42Z"
              fill={ink}
            />
            <rect x="79" y="34" width="63" height="88" rx="13" fill={accent} />
            <rect x="91" y="46" width="39" height="15" rx="5" />
            <circle cx="110" cy="84" r="15" fill={shade} />
            <circle cx="110" cy="84" r="7" />
            <rect x="69" y="100" width="18" height="29" rx="6" fill={ink} />
            <rect x="134" y="100" width="18" height="29" rx="6" fill={ink} />
            <path
              d="M110 84Q57 57 58 99Q55 136 96 112Q140 90 166 119Q181 127 175 86L158 36"
              fill="none"
            />
            <path d="M149 26L157 24L170 62L163 65Z" fill={accent} />
          </g>
        )}
      </svg>
    </div>
  );
}
