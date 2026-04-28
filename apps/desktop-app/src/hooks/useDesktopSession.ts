import { useContext } from "react";
import {
  DesktopSessionContext,
  type DesktopSessionContextType,
} from "@/contexts/DesktopSessionContext";

/**
 * Consumes the shared DesktopSessionContext.
 * Must be rendered inside <DesktopSessionProvider>.
 */
export function useDesktopSession(): DesktopSessionContextType {
  const ctx = useContext(DesktopSessionContext);
  if (!ctx)
    throw new Error(
      "useDesktopSession must be used within DesktopSessionProvider",
    );
  return ctx;
}
