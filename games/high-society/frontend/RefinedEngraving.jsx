const pearlPositions = Array.from({ length: 15 }, (_, index) => {
    const angle = index * Math.PI / 14;
    return [80 - 40 * Math.cos(angle), 30 + 60 * Math.sin(angle)];
});

function LaurelBranch() {
    return <>
        <path className="hsa-art-gold" d="M72 104Q60 101 53 95Q45 86 41 77Q36 66 37 55Q37 43 42 34Q44 29 47 23" />
        <path d="M42 34C30 32 27 19 31 15C40 17 46 25 42 34ZM37 55C24 53 20 41 24 36C34 38 40 46 37 55ZM41 77C27 75 21 63 25 58C35 60 42 69 41 77ZM53 95C40 96 29 88 29 82C40 80 49 86 53 95Z" />
    </>;
}

export function RefinedEngraving({ kind }) {
    const art = {
        1: <>
            <path d="M52 21H66V35L73 51V102H45V51L52 35ZM52 27H66M45 63H73M45 88H73" />
            <path d="M93 28H115V47C115 57 110 63 104 63S93 57 93 47ZM104 63V100M93 100H115M93 41H115" />
            <path className="hsa-art-gold" d="M59 69L66 76L59 83L52 76ZM52 32H66M108 17L111 11M118 24L124 22M96 18L94 12" />
        </>,
        2: <>
            <path d="M68 21H92V34H68ZM60 34H100V46H60ZM52 46H108L114 58V102H46V58Z" />
            <path d="M63 63H97V86H63Z" />
            <path className="hsa-art-gold" d="M80 66L88 74.5L80 83L72 74.5ZM53 53H107M53 96H107M72 26H88" />
        </>,
        3: <>
            <path className="hsa-art-gold" d="M40 30A40 60 0 0 0 120 30" />
            {pearlPositions.map(([cx, cy], index) => <circle className="hsa-pearl" key={index} cx={cx} cy={cy} r="4.2" />)}
            <path d="M80 94.2V98M80 98L89 106L80 114L71 106Z" />
            <circle cx="40" cy="22" r="3" /><circle cx="120" cy="22" r="3" />
            <path className="hsa-art-gold" d="M40 25V25.8M120 25V25.8" />
        </>,
        4: <>
            <circle cx="80" cy="15" r="7" /><path d="M75 22H85V30H75ZM80 30V34" />
            <circle cx="80" cy="70" r="36" /><circle cx="80" cy="70" r="29" />
            {Array.from({ length: 12 }, (_, index) => <path key={index} transform={`rotate(${index * 30} 80 70)`} d="M80 44V48" />)}
            <path d="M80 70V52M80 70L94 78" /><circle className="hsa-art-solid" cx="80" cy="70" r="2" />
            <path className="hsa-art-gold" d="M72 26H88" />
        </>,
        5: <>
            <path d="M68 20H92L88 35L101 54L93 69L119 105H41L67 69L59 54L72 35Z" />
            <path d="M80 35V66M67 69H93M80 8V20M72 12H88" />
            <path className="hsa-art-gold" d="M63 54H97M53 96L70 75M65 99L76 75M107 96L90 75M95 99L84 75M48 100H112" />
        </>,
        6: <>
            <path d="M20 73H37L54 47H95L117 73H140V91H132A14 14 0 0 0 104 91H62A14 14 0 0 0 34 91H20Z" />
            <path d="M47 71L60 53H90L106 71ZM78 53V71M66 84H99M85 78H93" />
            <circle cx="48" cy="91" r="10" /><circle cx="118" cy="91" r="10" />
            <circle className="hsa-art-gold" cx="48" cy="91" r="4" /><circle className="hsa-art-gold" cx="118" cy="91" r="4" />
            <path className="hsa-art-gold" d="M23 79H29M131 79H137M17 107H143" />
        </>,
        7: <>
            <path d="M80 14V88M75 25V84H35ZM86 33V84H121ZM32 88H125M25 93H135L121 107H41Z" />
            <path className="hsa-art-gold" d="M44 79L70 39M80 14L99 20L80 26M29 114Q36 109 43 114Q50 119 57 114Q64 109 71 114Q78 119 85 114Q92 109 99 114Q106 119 113 114Q120 109 127 114" />
        </>,
        8: <>
            <path d="M32 44L80 16L128 44ZM38 44H122V107H38ZM46 107V52H70V107M90 107V52H114V107M74 107V80H86V107" />
            <path d="M52 60H64V75H52ZM96 60H108V75H96ZM52 84H64V98H52ZM96 84H108V98H96ZM76 31H84V38H76Z" />
            <path className="hsa-art-gold" d="M43 40L80 21L117 40M38 48H122M31 112H129M80 85V102" />
        </>,
        9: <>
            <path d="M40 12H120V88H40ZM47 19H113V81H47ZM74 88V98H86V88M66 98H94V106H66ZM60 111H100" />
            <path d="M80 46c-17 0-17-21 0-21 12 0 16 14 6 20l12 24H62l12-24" />
            <path className="hsa-art-gold" d="M59 75H101" />
            <path className="hsa-art-gold" d="M80 7V3M73 7H87M27 36H33M127 36H133M27 64H33M127 64H133" />
        </>,
        10: <>
            <path d="M20 106V59H58V47H102V59H140V106ZM16 59L40 37L64 59M54 47L80 23L106 47M96 59L120 37L144 59M58 59V106M102 59V106" />
            <path d="M27 70H37V84H27ZM43 70H53V84H43ZM107 70H117V84H107ZM123 70H133V84H123ZM66 57H76V71H66ZM84 57H94V71H84ZM74 106V82H86V106" />
            <path className="hsa-art-gold" d="M80 9V23M80 9L95 14L80 19M40 26V37M120 26V37M16 112H144M27 94H53M107 94H133" />
        </>,
        PRESTIGE: <>
            <path d="M62 47L72 34H88L98 47L80 78ZM62 47H98M72 34V47L80 78L88 47V34M72 47L80 34L88 47" />
            <LaurelBranch /><g transform="translate(160 0) scale(-1 1)"><LaurelBranch /></g>
            <path className="hsa-art-gold" d="M65 111L80 101L95 111" />
        </>,
        FAUX_PAS: <>
            <path d="M58 18H102V48C102 61 92 68 80 68S58 61 58 48ZM80 68V102M62 102H98M58 34H73M85 34H102" />
            <path className="hsa-art-gold" d="M80 18L72 37L86 45L75 66M35 81L44 77L38 89ZM43 99L49 90L50 103ZM113 76L124 83L113 85Z" />
        </>,
        PASSE: <>
            <path d="M80 105V64Q80 54 76 50M54 28C53 17 67 13 74 21C86 17 94 29 86 38C89 49 73 55 65 46C54 48 47 38 54 28Z" />
            <path d="M80 83C60 67 48 73 46 75C49 88 64 94 80 83ZM80 70C95 52 108 55 111 58C107 73 96 80 80 70Z" />
            <path className="hsa-art-gold" d="M61 31C68 22 81 27 76 37C74 41 67 39 67 35M116 87C125 82 131 87 127 95C125 100 119 103 114 104C119 97 119 92 116 87ZM46 110H99" />
        </>,
        SCANDALE: <>
            <path d="M40 24Q80 43 120 24V61C120 86 99 104 80 111C61 104 40 86 40 61ZM50 52Q62 40 74 51Q62 61 50 52ZM86 51Q98 40 110 52Q98 61 86 51ZM80 58L76 71H83M63 87Q80 76 97 87" />
            <path className="hsa-art-gold" d="M89 35L79 51L88 63L74 83L80 109M26 29L33 33M127 33L134 29" />
        </>,
    }[kind];
    return <svg className="hsa-art" viewBox="0 0 160 120" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{art}</svg>;
}
