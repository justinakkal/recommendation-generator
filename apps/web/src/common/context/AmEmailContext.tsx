import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

const STORAGE_KEY = "rg-mock-am-email";

const PRESET_EMAILS = [
  { label: "Sam Okafor (account team)", value: "sam.okafor@miqdigital.com" },
  {
    label: "Hannah Pruett (other AM)",
    value: "hannah.pruett@miqdigital.com",
  },
  { label: "No filter", value: "" },
];

type AmEmailContextValue = {
  amEmail: string;
  setAmEmail: (value: string) => void;
  presets: typeof PRESET_EMAILS;
};

const AmEmailContext = createContext<AmEmailContextValue | null>(null);

function readStoredEmail(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? PRESET_EMAILS[0].value;
  } catch {
    return PRESET_EMAILS[0].value;
  }
}

export function AmEmailProvider({ children }: { children: ReactNode }) {
  const [amEmail, setAmEmailState] = useState(readStoredEmail);

  const setAmEmail = useCallback((value: string) => {
    setAmEmailState(value);
    try {
      if (value) {
        localStorage.setItem(STORAGE_KEY, value);
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      /* ignore quota */
    }
  }, []);

  const value = useMemo(
    () => ({ amEmail, setAmEmail, presets: PRESET_EMAILS }),
    [amEmail, setAmEmail],
  );

  return (
    <AmEmailContext.Provider value={value}>{children}</AmEmailContext.Provider>
  );
}

export function useAmEmail(): AmEmailContextValue {
  const ctx = useContext(AmEmailContext);
  if (!ctx) {
    throw new Error("useAmEmail must be used within AmEmailProvider");
  }
  return ctx;
}