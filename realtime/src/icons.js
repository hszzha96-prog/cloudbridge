const marks={
  star:'<path fill="currentColor" d="M12 2l3 6.65L22 10l-5 5 1 7-6-3.4L6 22l1-7-5-5 7-1.35z"/>',
  tower:'<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M3 2h4v4h3V2h4v4h3V2h4v7l-3 3 1 7 2 1v2H3v-2l2-1 1-7-3-3zm7 17h4v-4a2 2 0 0 0-4 0z"/>',
  bolt:'<path fill="currentColor" d="M14 1 4 14h7l-1 9 10-14h-7z"/>',
  heart:'<path fill="currentColor" d="M12 21 3 12C-2 5 7 0 12 6c5-6 14-1 9 6Z"/>',
  refresh:'<path d="M3 11a9 9 0 0 1 15.4-5.3L21 9m0-6v6h-6m6 4a9 9 0 0 1-15.4 5.3L3 15m0 6v-6h6"/>',
  book:'<path d="M12 6C9 4 6 3 2 4v15c4-1 7 0 10 2 3-2 6-3 10-2V4c-4-1-7 0-10 2Zm0 0v15M5 8l4 1m-4 3 4 1m6-4 4-1m-4 5 4-1"/>',
  help:'<path d="M7 8a5 5 0 1 1 7 4.5c-1.5.7-2 1.5-2 3m0 4.8v-.1" stroke-width="3.5"/>',
  sound:'<path fill="currentColor" d="M2 9h4l5-5v16l-5-5H2Z"/><path d="M15 8c2.6 2 2.6 6 0 8m3.5-12c5.2 4.5 5.2 11.5 0 16"/>',
  mute:'<path fill="currentColor" d="M2 9h4l5-5v16l-5-5H2Z"/><path d="m15 9 6 6m-6 0 6-6"/>',
  settings:'<path fill="currentColor" stroke="none" fill-rule="evenodd" d="m9.6 1-.8 3-2 .9-2.9-.8L1 8l2.2 2.2v3.5L1 16l2.8 4.1 3-.9 2.1 1 .7 2.8h4.8l.7-2.8 2.1-1 3 .9L23 16l-2.2-2.3v-3.5L23 8l-2.9-3.9-2.9.8-2-.9-.8-3zM12 7.3a4.7 4.7 0 1 1 0 9.4 4.7 4.7 0 1 1 0-9.4"/>',
  auto:'<path d="m3 21 14-14 2 2L5 23ZM5 2v6M2 5h6m10 10v6m-3-3h6M16 1v2m-1-1h2"/>',
  play:'<path fill="currentColor" d="m6 3 14 9-14 9Z"/>',
  pause:'<path fill="currentColor" d="M6 4h3v16H6zm9 0h3v16h-3z"/>',
  flag:'<path d="M4 22V3m0 1c6-5 10 4 17-1v11c-7 5-11-4-17 1" />',
  fight:'<path fill="currentColor" stroke="none" d="M1 1l6 1 11 12 2-2 2 2-3 3 4 4-2 2-4-4-3 3-2-2 2-2L2 7Zm22 0-6 1-4 5 4 4 5-4ZM7 13l-1 1-2-2-2 2 3 3-4 4 2 2 4-4 3 3 2-2-2-2 1-1Z"/>',
  wing:'<path d="m4 21 11-11M7 18l-1-6 7-7 9-3-3 9-7 7z"/>',
  swift:'<path d="M2 5h7L6 2m-4 9h5m-5 6h3m15-5L9 20l6-8-5-7Z"/>',
  burst:'<path d="M12 1l2 7 6-4-3 6 6 2-6 2 3 6-6-3-2 6-2-6-6 3 3-6-6-2 6-2-3-6 6 4Z"/>',
  shield:'<path d="m12 2 9 4c0 9-2 12-9 16-7-4-9-7-9-16z"/><path d="M12 6v11"/>',
  castle:'<path d="M3 21h18V6h-3v5h-3V5l-3-3-3 3v6H6V6H3zm7-1v-5h4v5"/>',
  gem:'<path d="M6 4h12l5 6-11 12L1 10zM1 10h22M9 5l-2 5 5 12 5-12-2-5"/>',
  close:'<path d="M4 4l16 16M4 20 20 4"/>',
  down:'<path d="m5 9 7 7 7-7" stroke-width="3"/>',
  left:'<path d="M21 12H4m8-8-8 8 8 8"/>',
  plus:'<path d="M4 12h16M12 4v16" stroke-width="3"/>',
  cursor:'<path d="M8 13V4a2 2 0 1 1 4 0v6c1-3 4-2 4 0 2-2 4 0 4 1 2 0 2 2 2 4l-2 7H9l-7-8c-1-3 2-4 6-1Z"/>',
  undo:'<path d="M9 4 3 10l6 6M3 10h10c6 0 8 4 8 10"/>',
  eye:'<path d="M2 12Q12-3 22 12 12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>'
}
export const icon=(name,size=24)=>'<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">'+(marks[name]||marks.star)+'</svg>'
export const crest=`<svg width="90" height="82" viewBox="0 0 100 86" fill="none" aria-hidden="true">
<defs><linearGradient id="metal" x2=".2" y2="1"><stop stop-color="#fff9bd"/><stop offset=".47" stop-color="#ffcf52"/><stop offset="1" stop-color="#e58528"/></linearGradient>
<g id="feather" stroke="#583723" stroke-width="1.8" stroke-linejoin="round"><path fill="url(#metal)" d="M44 60C15 63 8 42 2 12l38 15z"/><path fill="#ffffd8" d="M34 34C19 32 11 27 3 13l31 13zM35 46Q16 42 8 30l26 7zM37 57q-13-1-21-13l20 5Z"/></g></defs>
<use href="#feather"/><use href="#feather" transform="translate(100 0)scale(-1 1)"/>
<path fill="url(#metal)" stroke="#612e20" stroke-width="2" d="M50 3 79 27 70 60 50 80 30 60 21 27Z"/>
<path fill="#18489c" stroke="#683720" stroke-width="2" d="m50 13 22 18-8 25-14 15-14-15-8-25Z"/>
<path fill="#43ddff" d="M50 14 30 31l20 12 20-12Z"/><path fill="#1984e9" d="M30 32 50 68V44Z"/><path fill="#fffac6" d="m50 20 5 16 12 5-12 4-5 16-5-16-13-4 13-5Z"/></svg>`
