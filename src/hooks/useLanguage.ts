import { useEffect, useState } from "react";
import { translations, type Language } from "../i18n";

const STORAGE_KEY = "tdb-parking-language";

function getSavedLanguage(): Language {
  return window.localStorage.getItem(STORAGE_KEY) === "ml" ? "ml" : "en";
}

export function useLanguage() {
  const [language, setLanguage] = useState<Language>(getSavedLanguage);

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = language === "ml"
      ? "TDB പാർക്കിംഗ് — തിരുവിതാംകൂർ ദേവസ്വം ബോർഡ്"
      : "TDB Parking — Travancore Devaswom Board";
    window.localStorage.setItem(STORAGE_KEY, language);
  }, [language]);

  return { language, setLanguage, t: translations[language] };
}
