export const courseMapping = {
  "/pottery": "pottery tuesdays",
  "/artistic-vision": "artistic vision",
  "/get-ink": "get ink!",
  "/singing": "vocal coaching",
  "/extended-voice-lab": "extended voice lab",
  "/performing-words": "performing words",
  "/singing-basics": "singing basics weekend",
};

export const getCreditKey = (path) =>
  courseMapping[path] || (path ? path.replace(/\//g, "") : "workshop");

export const formatDate = (dateStr) => {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  return parts.length === 3 ? `${parts[2]}.${parts[1]}.${parts[0]}` : dateStr;
};

export const formatPronouns = (pronouns, currentLang = "en") => {
  if (!pronouns) return "";
  const mapping = {
    they: currentLang === "de" ? "Keine" : "They/Them",
    she: currentLang === "de" ? "Sie/Ihr" : "She/Her",
    he: currentLang === "de" ? "Er/Ihm" : "He/Him",
  };
  return pronouns
    .split(", ")
    .map((p) => {
      const trimmed = p.trim();
      if (trimmed.includes(" / ")) {
        const parts = trimmed.split(" / ");
        return parts[currentLang === "de" ? 1 : 0] || trimmed;
      }
      return mapping[trimmed] || trimmed;
    })
    .join(", ");
};
