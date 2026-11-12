import { useId } from 'react';

type EvolutionLandscapeProps = { variant?: 'hero' | 'map' };

/** Original decorative world; reward information remains in the accessible UI. */
export function EvolutionLandscape({ variant = 'hero' }: EvolutionLandscapeProps) {
  const id = `evolution-world-${useId().replace(/:/g, '')}`;
  const paint = (name: string) => `url(#${id}-${name})`;

  return (
    <svg
      className={`evolution-landscape evolution-landscape--${variant}`}
      viewBox="0 0 440 270"
      fill="none"
      aria-hidden="true"
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id={`${id}-grass`} x1="147" y1="108" x2="248" y2="222" gradientUnits="userSpaceOnUse">
          <stop stopColor="#C9EE8D" /><stop offset="1" stopColor="#68C799" />
        </linearGradient>
        <linearGradient id={`${id}-earth`} x1="181" y1="181" x2="233" y2="257" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2C937C" /><stop offset="1" stopColor="#164C50" />
        </linearGradient>
        <linearGradient id={`${id}-water`} x1="135" y1="155" x2="198" y2="205" gradientUnits="userSpaceOnUse">
          <stop stopColor="#5AF3D3" /><stop offset="1" stopColor="#159BA6" />
        </linearGradient>
        <linearGradient id={`${id}-leaves`} x1="-17" y1="-58" x2="18" y2="-7" gradientUnits="userSpaceOnUse">
          <stop stopColor="#B0EC80" /><stop offset="0.5" stopColor="#54C784" /><stop offset="1" stopColor="#1C8C70" />
        </linearGradient>
        <linearGradient id={`${id}-gold`} x1="221" y1="67" x2="281" y2="139" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFF1AA" /><stop offset="0.45" stopColor="#FFCF57" /><stop offset="1" stopColor="#DC9540" />
        </linearGradient>
        <radialGradient id={`${id}-glow`}>
          <stop stopColor="#CBFFE0" stopOpacity="0.4" /><stop offset="1" stopColor="#96EBCF" stopOpacity="0" />
        </radialGradient>
        <g id={`${id}-tree`}>
          <ellipse cy="3" rx="18" ry="6" fill="#267767" opacity="0.22" />
          <path d="M-3 1 0-32 5-32 5 1Q1 5-3 1Z" fill="#805C47" />
          <path d="M2-15-10-27M3-23 13-36" stroke="#805C47" strokeWidth="3" strokeLinecap="round" />
          <path d="M-20-34C-27-44-19-56-9-55-8-69 14-70 19-54 32-51 32-31 20-27 9-17-10-20-14-26-23-25-28-32-20-34Z" fill={paint('leaves')} />
          <path d="M-16-45Q-18-52-8-53M-3-60Q6-64 12-58" stroke="#D2F8A6" strokeWidth="4" strokeLinecap="round" opacity="0.7" />
        </g>
        <g id={`${id}-flower`}>
          <path d="M0 0V-9M0-2Q-7-7-7-2Q-5 1 0 0" stroke="#298B68" strokeWidth="2" strokeLinecap="round" />
          <path d="M0-14C4-19 8-13 5-10 9-7 4-2 0-6-4-2-9-7-5-10-8-13-4-19 0-14Z" fill="#FFE5A3" />
          <circle cy="-10" r="2.5" fill="#EDAA46" />
        </g>
        <g id={`${id}-sparkle`} fill="#E5F8AE">
          <path d="M0-6 1.8-1.8 6 0 1.8 1.8 0 6-1.8 1.8-6 0-1.8-1.8Z" />
        </g>
      </defs>

      <ellipse cx="245" cy="123" rx="169" ry="122" fill={paint('glow')} />
      <g fill="#95DFD0" opacity="0.16">
        <path d="M35 128 87 60Q95 50 102 63L150 124ZM284 119 332 49Q338 42 346 53L395 128Z" />
        <path d="M67 126 125 81Q134 73 142 81L189 127ZM255 127 304 82Q312 74 321 82L366 132Z" />
      </g>
      <g fill="#D6FBE9" opacity="0.68">
        <path d="M59 67C45 67 44 54 57 52 56 39 75 35 83 46 94 40 104 46 104 54 122 54 124 67 109 67Z" />
        <path d="M324 84C314 84 313 74 325 72 325 59 343 54 351 67 363 61 374 68 373 74 386 74 386 84 375 84Z" opacity="0.55" />
        <path d="M160 39C152 39 153 31 160 30 161 22 172 20 177 29 184 24 193 29 192 33 202 34 199 40 191 40Z" opacity="0.35" />
      </g>
      <ellipse cx="227" cy="247" rx="102" ry="12" fill="#083B40" opacity="0.2" />

      <g opacity="0.82">
        <path d="M35 155 57 141 90 153 84 174 62 187 44 173Z" fill="#267D70" />
        <path d="M35 155Q52 137 69 143L90 153Q76 169 56 167Z" fill="#7DCA94" />
        <path d="M360 145 387 131 412 142 402 162 381 173 369 160Z" fill="#25796C" />
        <path d="M360 145Q379 126 394 133L412 142Q395 155 379 155Z" fill="#93D6A0" />
        <use href={`#${id}-tree`} transform="translate(385 143) scale(.48)" />
        <path d="M58 153 61 134 67 129 73 138 69 154Z" fill="#89E4C7" />
        <path d="M61 134 67 129 66 152 58 153Z" fill="#C6F6CC" />
      </g>

      <path d="M89 162Q94 135 157 121L247 114Q313 118 349 158L341 200 309 218 288 238 248 245 219 258 179 244 137 239 121 217 99 208Z" fill={paint('earth')} />
      <path d="m112 190 26 24 10 21 29-1 28 19-26-9-42-5-16-22-22-9-10-46Z" fill="#225E57" opacity="0.7" />
      <path d="m280 203-8 29 16 6 21-20 32-18 8-42-21 25Z" fill="#206C63" opacity="0.65" />
      <path d="m204 212 10 29 5 17 20-12 9-29Z" fill="#1A5654" opacity="0.65" />
      <path d="M89 160Q90 137 151 121 208 104 263 114 328 124 349 157 357 181 300 204 248 226 190 216 123 212 95 183 86 175 89 160Z" fill={paint('grass')} />
      <path d="M91 171Q116 207 194 212 267 225 334 184" stroke="#C9F2A2" strokeWidth="5" strokeLinecap="round" opacity="0.66" />
      <path d="M291 196C304 180 291 166 266 166H223C202 167 197 148 223 137L250 124" stroke="#6DAF83" strokeWidth="20" strokeLinecap="round" opacity="0.35" />
      <path d="M290 193C302 178 289 162 264 163H223C202 164 201 149 225 137L250 124" stroke="#F9EAC0" strokeWidth="15" strokeLinecap="round" />
      <path d="M290 190C298 178 283 166 261 167H223" stroke="#FFF6DB" strokeWidth="3" strokeLinecap="round" opacity="0.85" />

      <path d="M119 170C121 155 142 146 161 151 174 154 176 166 191 171 208 177 203 195 184 201 157 210 126 198 119 182Z" fill="#D5E9AD" />
      <path d="M127 173C127 159 145 154 160 159 174 163 171 170 187 176 200 181 193 194 178 196 152 202 128 190 127 173Z" fill={paint('water')} />
      <path d="M137 170Q150 160 161 168M155 188Q167 193 180 187" stroke="#C5FFDC" strokeWidth="3" strokeLinecap="round" opacity="0.8" />
      <ellipse cx="144" cy="181" rx="7" ry="3.5" fill="#91E691" />
      <path d="m144 181 5-3" stroke="#4BBDA0" strokeWidth="1.5" />
      <ellipse cx="192" cy="170" rx="6" ry="3" fill="#95BB95" />
      <ellipse cx="116" cy="181" rx="5" ry="3" fill="#E2E8B8" />

      <use href={`#${id}-tree`} transform="translate(145 143) scale(.9)" />
      <use href={`#${id}-tree`} transform="translate(114 155) scale(.58)" />
      <use href={`#${id}-tree`} transform="translate(313 151) scale(.72)" />
      <use href={`#${id}-tree`} transform="translate(322 176) scale(.46)" />

      <ellipse cx="252" cy="133" rx="31" ry="9" fill="#337F61" opacity="0.22" />
      <path d="m223 130 30-11 30 10v8l-30 12-30-11Z" fill="#6CA887" />
      <path d="m223 129 30-10 30 10-30 12Z" fill="#D4F2BA" />
      <path d="M230 127V97C230 63 275 63 275 97v30l-9 4V97c0-23-27-23-27 0v34Z" fill="#B8863B" />
      <path d="M226 126V95C226 61 271 61 271 95v31l-9 4V95c0-23-27-23-27 0v35Z" fill={paint('gold')} />
      <path d="M231 92C234 70 260 71 266 87" stroke="#FFF4B4" strokeWidth="3" strokeLinecap="round" />
      <path d="m247 59 7 12-7 12-7-12Z" fill="#FAD76E" />
      <path d="m247 59 7 12h-7Z" fill="#FFF7C1" />
      <ellipse cx="249" cy="118" rx="11" ry="4" fill="#367D62" opacity="0.24" />
      <path d="M250 108C236 108 235 93 257 89 262 101 257 110 250 108Z" fill="#D5FFC0" />
      <path d="M244 113Q247 101 254 95" stroke="#64B57E" strokeWidth="2.5" strokeLinecap="round" />

      <path d="M287 132V96" stroke="#805F46" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M288 95c12-7 15 5 27-1l-4 11c-12 6-16-6-23 0Z" fill="#FFD36C" />
      <circle cx="287" cy="93" r="3.5" fill="#FFF0AA" />
      <use href={`#${id}-flower`} transform="translate(211 199) scale(.8)" />
      <use href={`#${id}-flower`} transform="translate(302 189) scale(.7)" />
      <use href={`#${id}-flower`} transform="translate(175 138) scale(.6)" />
      <g fill="#E9F8B7">
        <ellipse cx="210" cy="132" rx="4" ry="2" /><ellipse cx="288" cy="149" rx="5" ry="2.5" />
        <ellipse cx="224" cy="203" rx="5" ry="2.5" /><ellipse cx="164" cy="208" rx="4" ry="2" />
      </g>
      <g stroke="#459F74" strokeWidth="2" strokeLinecap="round">
        <path d="m187 145-2-5m2 5 4-4m87 40-2-5m2 5 4-4m-135 16-2-5m2 5 4-3" />
      </g>
      <use href={`#${id}-sparkle`} transform="translate(204 79)" />
      <use href={`#${id}-sparkle`} transform="translate(295 57) scale(.72)" />
      <use href={`#${id}-sparkle`} transform="translate(345 112) scale(.6)" />
      <g fill="#E3F5B5">
        <circle cx="192" cy="106" r="2" /><circle cx="286" cy="75" r="2.5" />
        <circle cx="325" cy="210" r="2" /><circle cx="85" cy="120" r="2" />
      </g>
    </svg>
  );
}

type RewardChestProps = { mega?: boolean; bonus?: boolean; className?: string };

export function RewardChest({ mega = false, bonus = false, className }: RewardChestProps) {
  const id = `evolution-chest-${useId().replace(/:/g, '')}`;
  const front = 'M14 77V40C14 32 26 28 43 28S72 32 72 40V77Q72 80 69 80H17Q14 80 14 77Z';
  const lid = 'M14 49V40C14 32 26 28 43 28S72 32 72 40V49Z';
  const roof = 'M14 40C14 32 26 28 43 28S72 32 72 40L84 34C84 26 72 22 55 22S26 26 26 34Z';
  const colors = mega
    ? { light: '#FFE68E', main: '#F5B945', shade: '#CF7E29', deep: '#8B4A24', trim: '#FFF1B5' }
    : bonus
      ? { light: '#DBB8FF', main: '#A47CF0', shade: '#7350B8', deep: '#4C327B', trim: '#F6DB98' }
      : { light: '#9AF0CA', main: '#43C3A0', shade: '#269583', deep: '#155F5F', trim: '#FFE199' };

  return (
    <svg
      className={className}
      viewBox="0 0 100 100"
      fill="none"
      aria-hidden="true"
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient
          id={`${id}-lid`}
          x1="30"
          y1="28"
          x2="53"
          y2="50"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor={colors.light} />
          <stop offset="1" stopColor={colors.main} />
        </linearGradient>
        <linearGradient
          id={`${id}-front`}
          x1="23"
          y1="50"
          x2="62"
          y2="82"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor={colors.main} />
          <stop offset="1" stopColor={colors.shade} />
        </linearGradient>
        <clipPath id={`${id}-face`}>
          <path d={front} />
        </clipPath>
        <clipPath id={`${id}-roof`}>
          <path d={roof} />
        </clipPath>
      </defs>
      <ellipse cx="49" cy="84" rx="34" ry="4.5" fill={colors.deep} opacity="0.16" />
      {mega && (
        <path
          d="m11 28 1.5-4 1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5Zm77-8 2-5 2 5 5 2-5 2-2 5-2-5-5-2Z"
          fill="#FFD878"
        />
      )}
      <g stroke={colors.deep} strokeWidth="2.3" strokeLinejoin="round">
        <path d="m72 49 12-6v31l-12 6Z" fill={colors.shade} />
        <path d={roof} fill={colors.light} />
        <g clipPath={`url(#${id}-roof)`} stroke="none">
          <path
            d="m24 31 12-6q3-1.3 7-2l-12 6q-4 .6-7 2Zm32-2 12-6q4 .7 7 2l-12 6q-3-1.4-7-2Z"
            fill={colors.trim}
          />
        </g>
        <path d="m72 40 12-6v9l-12 6Z" fill={colors.shade} />
        <path d={front} fill={`url(#${id}-front)`} />
        <path d={lid} fill={`url(#${id}-lid)`} />
      </g>
      <g clipPath={`url(#${id}-face)`}>
        <path d="M16 66h54" stroke={colors.deep} strokeWidth="1.4" opacity=".16" />
        <path d="M24 20h7v61h-7Zm32 0h7v61h-7Z" fill={colors.trim} />
        <path d="M25.5 32v44M57.5 31v45" stroke="#FFFADE" strokeWidth="1.3" opacity=".65" />
      </g>
      <path d="M14 49h58l12-6" stroke={colors.deep} strokeWidth="2.6" strokeLinejoin="round" />
      <rect x="38" y="46" width="12" height="15" rx="2.6" fill={colors.deep} opacity=".2" />
      <rect
        x="37"
        y="44.5"
        width="12"
        height="15"
        rx="2.6"
        fill="#FFF0B7"
        stroke={colors.deep}
        strokeWidth="1.2"
      />
      <circle cx="43" cy="50.5" r="2.1" fill={colors.deep} />
      <path d="m42 52-.7 4.5h3.4L44 52Z" fill={colors.deep} />
      <circle cx="27.5" cy="70" r="1.25" fill={colors.deep} opacity=".6" />
      <circle cx="59.5" cy="70" r="1.25" fill={colors.deep} opacity=".6" />
    </svg>
  );
}
