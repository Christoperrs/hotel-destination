import React, { createContext, useContext, useEffect, useState } from "react";
import { Property } from "../types";
import {
  apiFetch,
  getActivePropertySlug,
  setActivePropertySlug,
} from "../lib/api";

interface TenantContextValue {
  slug: string;
  property: Property | null;
  loading: boolean;
  setSlug: (slug: string) => void;
  refreshProperty: (slugOverride?: string) => Promise<void>;
}

const TenantContext = createContext<TenantContextValue | undefined>(undefined);

export function TenantProvider({ children }: { children: React.ReactNode }) {
  const [slug, setSlugState] = useState<string>(() => getActivePropertySlug());
  const [property, setProperty] = useState<Property | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshProperty = async (slugOverride?: string) => {
    const targetSlug = (slugOverride || slug || "luxestay").trim().toLowerCase();
    setLoading(true);
    try {
      const data = await apiFetch<Property>(
        `/api/tenants?slug=${encodeURIComponent(targetSlug)}`
      );
      setProperty(data);
    } catch {
      // Fallback to default property if invalid slug was stored
      if (targetSlug !== "luxestay") {
        setActivePropertySlug("luxestay");
        setSlugState("luxestay");
        const fallback = await apiFetch<Property>(`/api/tenants?slug=luxestay`).catch(
          () => null
        );
        setProperty(fallback);
      } else {
        setProperty(null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshProperty(slug);
  }, [slug]);

  const setSlug = (nextSlug: string) => {
    const normalized = nextSlug.trim().toLowerCase();
    setActivePropertySlug(normalized);
    setSlugState(normalized);
  };

  return (
    <TenantContext.Provider
      value={{ slug, property, loading, setSlug, refreshProperty }}
    >
      {children}
    </TenantContext.Provider>
  );
}

export function useTenant() {
  const ctx = useContext(TenantContext);
  if (!ctx) throw new Error("useTenant must be used within TenantProvider");
  return ctx;
}
