import { createContext, useContext } from "react";
import type { Session } from "./model";
export const Context = createContext<Session | null>(null);
export function useSession() {
  const value = useContext(Context);
  if (!value) throw Error("Missing LendLoop session");
  return value;
}
