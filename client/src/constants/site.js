export const SITE = {
  name: "Methynix",
  fullName: "Methynix Software",
  tagline: "A software studio in Dodoma, Tanzania.",
  email: "info@methynix.com",
  phone: "+255 715 455 422",
  whatsapp: "255715455422",
  city: "Dodoma, Tanzania",
  addressLine: "Iyumbu, UDOM (CIVE campus), Dodoma",
  founded: "2024",

  map: {
    label: "Iyumbu, UDOM — Dodoma",
    latitude: -6.2295,
    longitude: 35.8108,
    zoom: 13,
  },

  social: {
    instagram: "",
    linkedin: "",
    github: "",
    x: "",
  },

  assets: {
    logo: "https://pub-fcdacb1cbeae45269efc0e8804f4c72b.r2.dev/methynix/methynix.png",
    hero: "https://pub-fcdacb1cbeae45269efc0e8804f4c72b.r2.dev/methynix/methynix.jpg",
    // Full-bleed hero background, served from R2.
    heroBg: "https://pub-fcdacb1cbeae45269efc0e8804f4c72b.r2.dev/methynix-website%20(new)/hero-background.jpg",
    signature: "https://pub-fcdacb1cbeae45269efc0e8804f4c72b.r2.dev/methynix/signature.png",
    kaspaLogo: "https://pub-fcdacb1cbeae45269efc0e8804f4c72b.r2.dev/methynix/KASPAAA.jpeg",
  },
};

export const DISCIPLINES = [
  {
    key: "web",
    name: "Websites and web apps",
    plain:
      "Company sites, online stores, dashboards, booking and payment systems that work well on phones and slow connections.",
    tools: ["React", "Node.js", "PostgreSQL"],
  },
  {
    key: "mobile",
    name: "Mobile apps",
    plain:
      "Android and iOS apps built from one codebase, with offline support and mobile money in mind.",
    tools: ["React Native", "Java"],
  },
  {
    key: "desktop",
    name: "Desktop software",
    plain:
      "Programs that run on Windows, macOS and Linux for shops, schools and offices that need to work without internet.",
    tools: ["Electron"],
  },
  {
    key: "animation",
    name: "2D animation",
    plain:
      "Short adverts, explainers and social clips, designed and animated in-house.",
    tools: ["After-effects style 2D", "Character work"],
  },
];

// Animation reel. Upload each video (MP4/H.264, 1080p) and a poster (JPG) to R2
// under "methynix-website (new)/animation/", then fill in `src` and `poster`.
// Items without a `src` are not shown.
export const ANIMATION_REEL = [
  { id: "brand-advert", name: "Brand advert", blurb: "30-second launch spot for a local brand.", src: "", poster: "" },
  { id: "explainer", name: "Explainer clip", blurb: "How a product works, in under a minute.", src: "", poster: "" },
  { id: "social-short", name: "Social short", blurb: "Vertical 15-second loop for Instagram and TikTok.", src: "", poster: "" },
];
