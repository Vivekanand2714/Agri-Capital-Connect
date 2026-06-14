"use client";

import axios from "axios";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";

import { API_BASE_URL, parseApiError } from "@/lib/auth";
import { getDefaultDashboardRoute, hasRole, readAuthUser, type AuthUser } from "@/lib/session";

type LandRecord = {
  id: number;
  user_id: number;
  location_name: string;
  acreage: number;
  crop_type: string;
  other_crop: string | null;
  polygon_geojson: string;
  document_path: string;
  verification_status: string;
  created_at: string | null;
  updated_at: string | null;
  has_active_lease?: boolean;
  has_lease_post?: boolean;
};

type NominatimResult = {
  display_name: string;
  lat: string;
  lon: string;
};

type LandsResponse = {
  lands: LandRecord[];
};

type PasswordModalState = {
  mode: "update" | "delete";
  land: LandRecord;
};

type LandRouteAction =
  | { mode: "add" }
  | { mode: "update" | "delete"; landId: number };

const CROP_OPTIONS = [
  "Cereals",
  "Millets",
  "Pulses",
  "Oilseeds",
  "Sugar Crops",
  "Fibre Crops",
  "Plantation Crops",
  "Spices & Condiments",
  "Fruits",
  "Vegetables",
  "Medicinal Crops",
  "Aromatic Crops",
  "Fodder Crops",
  "Floriculture Crops",
  "Narcotic & Stimulant Crops",
  "Industrial Crops",
  "Agro-forestry Crops",
  "Aquatic Crops",
  "Other",
];

const CROP_OPTIONS_MAP = new Map(CROP_OPTIONS.map((option) => [option.toLowerCase(), option]));

const LandPolygonMap = dynamic(() => import("@/components/lands/LandPolygonMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[420px] items-center justify-center bg-[#f8fbf5] text-sm text-[#52796f]">
      Loading map...
    </div>
  ),
});

const LeaseFeedMap = dynamic(() => import("@/components/lease/LeaseFeedMap"), {
  ssr: false,
  loading: () => <div className="h-64 bg-gray-100 animate-pulse rounded-xl" />
});

const buildPolygonGeoJson = (points: [number, number][]): string => {
  const coordinates = points.map(([lat, lng]) => [lng, lat]);
  if (coordinates.length > 0) {
    const [firstLng, firstLat] = coordinates[0];
    const [lastLng, lastLat] = coordinates[coordinates.length - 1];
    if (firstLng !== lastLng || firstLat !== lastLat) {
      coordinates.push([firstLng, firstLat]);
    }
  }

  return JSON.stringify({
    type: "Polygon",
    coordinates: [coordinates],
  });
};

const parsePolygonPoints = (polygonGeoJson: string): [number, number][] => {
  try {
    const parsed = JSON.parse(polygonGeoJson) as {
      type?: string;
      coordinates?: number[][][];
    };
    if (
      parsed.type !== "Polygon" ||
      !Array.isArray(parsed.coordinates) ||
      parsed.coordinates.length === 0
    ) {
      return [];
    }
    const ring = parsed.coordinates[0];
    if (!Array.isArray(ring)) {
      return [];
    }

    const points = ring
      .filter((point) => Array.isArray(point) && point.length === 2)
      .map(([lng, lat]) => [Number(lat), Number(lng)] as [number, number])
      .filter(([lat, lng]) => !Number.isNaN(lat) && !Number.isNaN(lng));

    if (points.length >= 2) {
      const [firstLat, firstLng] = points[0];
      const [lastLat, lastLng] = points[points.length - 1];
      if (firstLat === lastLat && firstLng === lastLng) {
        points.pop();
      }
    }
    return points;
  } catch {
    return [];
  }
};

const readRouteActionFromUrl = (): LandRouteAction | null => {
  if (typeof window === "undefined") {
    return null;
  }

  const params = new URLSearchParams(window.location.search);
  const action = params.get("action");
  if (action === "add") {
    return { mode: "add" };
  }

  if (action === "update" || action === "delete") {
    const landId = Number(params.get("landId"));
    if (!Number.isFinite(landId) || landId <= 0) {
      return null;
    }
    return { mode: action, landId };
  }

  return null;
};

const clearRouteActionFromUrl = () => {
  if (typeof window === "undefined") {
    return;
  }

  const currentUrl = new URL(window.location.href);
  currentUrl.searchParams.delete("action");
  currentUrl.searchParams.delete("landId");
  const normalizedUrl = `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`;
  window.history.replaceState({}, "", normalizedUrl);
};

export default function MyLandsPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const routeActionRef = useRef<LandRouteAction | null>(null);
  const hasAppliedRouteActionRef = useRef(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);

  const [lands, setLands] = useState<LandRecord[]>([]);
  const [isLoadingLands, setIsLoadingLands] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const [showLandForm, setShowLandForm] = useState(false);
  const [locationQuery, setLocationQuery] = useState("");
  const [locationName, setLocationName] = useState("");
  const [searchResults, setSearchResults] = useState<NominatimResult[]>([]);
  const [isSearchingLocation, setIsSearchingLocation] = useState(false);

  const [mapCenter, setMapCenter] = useState<[number, number]>([20.5937, 78.9629]);
  const [points, setPoints] = useState<[number, number][]>([]);
  const [isPolygonClosed, setIsPolygonClosed] = useState(false);

  const [acreage, setAcreage] = useState("");
  const [cropType, setCropType] = useState("");
  const [otherCrop, setOtherCrop] = useState("");
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [editingLandId, setEditingLandId] = useState<number | null>(null);
  const [editPassword, setEditPassword] = useState("");

  const [passwordModal, setPasswordModal] = useState<PasswordModalState | null>(null);
  const [passwordInput, setPasswordInput] = useState("");
  const [isHandlingPasswordAction, setIsHandlingPasswordAction] = useState(false);
  const [mapPreviewLand, setMapPreviewLand] = useState<LandRecord | null>(null);

  useEffect(() => {
    const initialize = () => {
      setUser(readAuthUser());
      routeActionRef.current = readRouteActionFromUrl();
      setIsHydrated(true);
    };
    initialize();
  }, []);

  const resetForm = useCallback(() => {
    setLocationQuery("");
    setLocationName("");
    setSearchResults([]);
    setMapCenter([20.5937, 78.9629]);
    setPoints([]);
    setIsPolygonClosed(false);
    setAcreage("");
    setCropType("");
    setOtherCrop("");
    setDocumentFile(null);
    setEditingLandId(null);
    setEditPassword("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, []);

  const openAddLandForm = useCallback(() => {
    resetForm();
    setShowLandForm(true);
    setStatusMessage("");
    setErrorMessage("");
  }, [resetForm]);

  const closeLandForm = () => {
    resetForm();
    setShowLandForm(false);
  };

  const openPasswordModal = useCallback((mode: "update" | "delete", land: LandRecord) => {
    setPasswordModal({ mode, land });
    setPasswordInput("");
    setErrorMessage("");
  }, []);

  const closePasswordModal = () => {
    setPasswordModal(null);
    setPasswordInput("");
  };

  const loadLands = useCallback(
    async (userId: number) => {
      setIsLoadingLands(true);
      try {
        const response = await axios.get<LandsResponse>(`${API_BASE_URL}/lands/user/${userId}/with-leases`);
        const fetchedLands = response.data.lands;
        setLands(fetchedLands);

        if (!hasAppliedRouteActionRef.current && routeActionRef.current) {
          const routeAction = routeActionRef.current;
          hasAppliedRouteActionRef.current = true;
          clearRouteActionFromUrl();

          if (routeAction.mode === "add") {
            openAddLandForm();
            setStatusMessage("Add land form opened from Profile.");
            return;
          }

          const selectedLand = fetchedLands.find((land) => land.id === routeAction.landId);
          if (!selectedLand) {
            setErrorMessage("Selected land was not found.");
            return;
          }

          openPasswordModal(routeAction.mode, selectedLand);
        }
      } catch (error) {
        const parsed = parseApiError(error);
        setErrorMessage(parsed.message);
      } finally {
        setIsLoadingLands(false);
      }
    },
    [openAddLandForm, openPasswordModal]
  );

  useEffect(() => {
    if (!isHydrated) {
      return;
    }

    if (!user) {
      router.replace("/login");
      return;
    }
    if (!hasRole(user, "landowner")) {
      router.replace(getDefaultDashboardRoute(user.roles));
      return;
    }
    void loadLands(user.id);
  }, [isHydrated, loadLands, router, user]);

  const startEditLand = (land: LandRecord, verifiedPassword: string) => {
    const parsedPoints = parsePolygonPoints(land.polygon_geojson);
    setEditingLandId(land.id);
    setEditPassword(verifiedPassword);
    setLocationName(land.location_name);
    setLocationQuery(land.location_name);
    setAcreage(String(land.acreage));
    setCropType(land.crop_type);
    setOtherCrop(land.other_crop ?? "");
    setPoints(parsedPoints);
    setIsPolygonClosed(parsedPoints.length >= 3);
    setSearchResults([]);
    setDocumentFile(null);
    if (parsedPoints.length > 0) {
      setMapCenter(parsedPoints[0]);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    setShowLandForm(true);
    setStatusMessage(`Password verified. Editing land #${land.id}.`);
    setErrorMessage("");
  };

  const handleProtectedAction = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage("");
    if (!user || !passwordModal) {
      return;
    }
    if (!passwordInput.trim()) {
      setErrorMessage("Enter your password.");
      return;
    }

    setIsHandlingPasswordAction(true);
    try {
      if (passwordModal.mode === "update") {
        const formData = new FormData();
        formData.append("user_id", String(user.id));
        formData.append("password", passwordInput);
        await axios.post(`${API_BASE_URL}/lands/${passwordModal.land.id}/authorize`, formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });

        const verifiedPassword = passwordInput;
        closePasswordModal();
        startEditLand(passwordModal.land, verifiedPassword);
      } else {
        const formData = new FormData();
        formData.append("user_id", String(user.id));
        formData.append("password", passwordInput);
        await axios.post(`${API_BASE_URL}/lands/${passwordModal.land.id}/delete`, formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });

        if (editingLandId === passwordModal.land.id) {
          closeLandForm();
        }
        closePasswordModal();
        setStatusMessage("Land deleted successfully.");
        await loadLands(user.id);
      }
    } catch (error) {
      const parsed = parseApiError(error);
      setErrorMessage(parsed.message);
    } finally {
      setIsHandlingPasswordAction(false);
    }
  };

  const handleLocationSearch = async () => {
    const query = locationQuery.trim();
    if (!query) {
      setErrorMessage("Enter a location to search.");
      return;
    }

    setErrorMessage("");
    setIsSearchingLocation(true);
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(query)}`,
        {
          headers: { Accept: "application/json" },
        }
      );
      if (!response.ok) {
        throw new Error("Location search failed.");
      }

      const results = (await response.json()) as NominatimResult[];
      setSearchResults(results);
      if (results.length === 0) {
        setStatusMessage("No location results found. Try a different search.");
      } else {
        setStatusMessage("");
      }
    } catch {
      setErrorMessage("Unable to search location right now.");
    } finally {
      setIsSearchingLocation(false);
    }
  };

  const selectLocationResult = (result: NominatimResult) => {
    const latitude = Number(result.lat);
    const longitude = Number(result.lon);
    if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
      setErrorMessage("Invalid location coordinates.");
      return;
    }
    setLocationName(result.display_name);
    setLocationQuery(result.display_name);
    setSearchResults([]);
    setMapCenter([latitude, longitude]);
    setPoints([]);
    setIsPolygonClosed(false);
    setStatusMessage("Location selected. Click on map to drop pins and close polygon.");
    setErrorMessage("");
  };

  const addMapPoint = (point: [number, number]) => {
    setPoints((previous) => [...previous, point]);
  };

  const closePolygon = () => {
    if (points.length < 3) {
      setErrorMessage("Add at least 3 points before closing polygon.");
      return;
    }
    setIsPolygonClosed(true);
    setErrorMessage("");
  };

  const undoLastPoint = () => {
    setPoints((previous) => previous.slice(0, -1));
    setIsPolygonClosed(false);
  };

  const clearPolygon = () => {
    setPoints([]);
    setIsPolygonClosed(false);
  };

  const handleSubmitLand = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStatusMessage("");
    setErrorMessage("");

    if (!user) {
      router.push("/login");
      return;
    }

    const cleanedLocationName = locationName.trim();
    if (cleanedLocationName.length < 3) {
      setErrorMessage("Please select a valid location from search.");
      return;
    }

    const parsedAcreage = Number(acreage);
    if (Number.isNaN(parsedAcreage) || parsedAcreage <= 0) {
      setErrorMessage("Acreage must be greater than 0.");
      return;
    }

    if (points.length < 3 || !isPolygonClosed) {
      setErrorMessage("Create a closed polygon on the map using pins.");
      return;
    }

    const canonicalCropType = CROP_OPTIONS_MAP.get(cropType.trim().toLowerCase());
    if (!canonicalCropType) {
      setErrorMessage("Select a valid crop from the dropdown.");
      return;
    }

    if (canonicalCropType === "Other" && !otherCrop.trim()) {
      setErrorMessage("Enter crop name when crop type is Other.");
      return;
    }

    if (!editingLandId && !documentFile) {
      setErrorMessage("Upload a document for verification.");
      return;
    }

    if (editingLandId && !editPassword) {
      setErrorMessage("Re-authenticate with password before updating this land.");
      return;
    }

    const formData = new FormData();
    formData.append("user_id", String(user.id));
    formData.append("location_name", cleanedLocationName);
    formData.append("acreage", String(parsedAcreage));
    formData.append("crop_type", canonicalCropType);
    formData.append("polygon_geojson", buildPolygonGeoJson(points));
    if (canonicalCropType === "Other") {
      formData.append("other_crop", otherCrop.trim());
    }
    if (documentFile) {
      formData.append("verification_document", documentFile);
    }

    setIsSubmitting(true);
    try {
      if (editingLandId) {
        formData.append("password", editPassword);
        await axios.put(`${API_BASE_URL}/lands/${editingLandId}`, formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        setStatusMessage("Land updated successfully.");
      } else {
        await axios.post(`${API_BASE_URL}/lands`, formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        setStatusMessage("Land added successfully.");
      }
      closeLandForm();
      await loadLands(user.id);
    } catch (error) {
      const parsed = parseApiError(error);
      setErrorMessage(parsed.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isHydrated || !user) {
    return (
      <main className="min-h-screen bg-[#f3f7ef] px-4 py-10">
        <section className="mx-auto max-w-6xl py-8 text-[#1b4332]">Loading My Lands...</section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,#f2faee_0%,#e6f1ec_36%,#dae9f7_100%)] px-4 py-8 sm:px-8">
      <section className="mx-auto max-w-7xl py-2 md:py-4">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#2f3e46]/15 pb-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#52796f]">
              Landowner
            </p>
            <h1 className="text-3xl font-bold text-[#1b4332]">My Lands</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {showLandForm && (
              <button
                type="button"
                onClick={closeLandForm}
                className="rounded-lg border border-[#1d3557]/20 px-4 py-2 text-sm font-semibold text-[#1d3557]"
              >
                {editingLandId ? "Cancel Edit" : "Hide Form"}
              </button>
            )}
          </div>
        </div>

        <section>
          <h2 className="text-2xl font-bold text-[#1b4332]">Saved Lands</h2>
          <p className="mt-2 text-sm text-[#52796f]">
            Use Profile page for add, update and delete actions.
          </p>
          {isLoadingLands ? (
            <p className="mt-3 text-sm text-[#52796f]">Loading lands...</p>
          ) : lands.length === 0 ? (
            <p className="mt-3 text-sm text-[#52796f]">No land records yet.</p>
          ) : (
            <div className="mt-6 flex flex-col gap-4">
              {lands.map((land) => (
                <article 
                  key={land.id} 
                  className={`rounded-2xl border border-[#1d3557]/15 p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6 transition-all hover:shadow-md ${land.has_active_lease ? 'bg-[#f8fbf6]' : 'bg-white'}`}
                >
                  <div className="flex items-start gap-4 flex-1">
                    <button 
                      onClick={() => setMapPreviewLand(land)}
                      className="mt-1 p-3 rounded-full bg-[#f1f5f9] text-[#1d3557] hover:bg-[#e2e8f0] transition-colors flex-shrink-0"
                    >
                      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 21s6-5.5 6-11a6 6 0 1 0-12 0c0 5.5 6 11 6 11Z" /><circle cx="12" cy="10" r="2" /></svg>
                    </button>
                    
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#52796f]">
                        {land.crop_type} {land.crop_type === "Other" && land.other_crop ? `(${land.other_crop})` : ""}
                      </p>
                      <h3 className="text-xl font-bold text-[#1b4332] leading-tight">{land.location_name}</h3>
                      <div className="mt-1 flex items-center gap-3 text-sm text-[#354f52]">
                        <span className="font-medium">{land.acreage} acres</span>
                        <span className="text-[#2f3e46]/30">•</span>
                        <span>Verification: <span className="font-semibold text-[#166534]">{land.verification_status.replace('dummy_', '')}</span></span>
                        {land.has_active_lease && (
                          <>
                            <span className="text-[#2f3e46]/30">•</span>
                            <span className="px-2 py-0.5 rounded-full bg-[#dcfce7] text-[#166534] text-[10px] font-bold uppercase tracking-wider">Leased</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 md:w-64">
                    {land.has_active_lease ? (
                      <>
                        <Link 
                          href={`/dashboard/landowner/leases?landId=${land.id}`}
                          className="flex-1 text-center rounded-lg bg-[#1b4332] py-2.5 text-xs font-bold text-white whitespace-nowrap"
                        >
                          Lease Dashboard
                        </Link>
                        <Link 
                          href="/dashboard/landowner/leases"
                          className="flex-1 text-center rounded-lg border border-[#1b4332] py-2.5 text-xs font-bold text-[#1b4332] whitespace-nowrap"
                        >
                          Agreement
                        </Link>
                      </>
                    ) : (
                      <Link 
                        href={`/dashboard/landowner/leases/post?landId=${land.id}`}
                        className="flex-1 text-center rounded-lg bg-[#2d6a4f] py-2.5 text-xs font-bold text-white whitespace-nowrap"
                      >
                        {land.has_lease_post ? "Update Lease" : "Post Lease"}
                      </Link>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {showLandForm && (
          <section className="mt-8 border-t border-[#2f3e46]/15 pt-6">
            <h2 className="text-2xl font-bold text-[#1b4332]">
              {editingLandId ? "Update Land" : "Add Land"}
            </h2>
            {editingLandId && (
              <p className="mt-1 text-sm text-[#52796f]">
                Password verified for this edit session.
              </p>
            )}

            <form className="mt-6 grid gap-6" onSubmit={handleSubmitLand}>
              <div className="grid gap-3 md:grid-cols-[1fr_auto]">
                <input
                  value={locationQuery}
                  onChange={(event) => setLocationQuery(event.target.value)}
                  className="rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
                  placeholder="Search location (village, city, address)"
                  required
                />
                <button
                  type="button"
                  onClick={handleLocationSearch}
                  disabled={isSearchingLocation}
                  className="rounded-xl bg-[#2d6a4f] px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {isSearchingLocation ? "Searching..." : "Search"}
                </button>
              </div>

              {searchResults.length > 0 && (
                <div className="max-h-52 overflow-auto rounded-xl border border-[#1d3557]/15 bg-[#f8fbf5]">
                  {searchResults.map((result) => (
                    <button
                      key={`${result.lat}-${result.lon}-${result.display_name}`}
                      type="button"
                      onClick={() => selectLocationResult(result)}
                      className="block w-full border-b border-[#1d3557]/10 px-4 py-3 text-left text-sm text-[#1d3557] hover:bg-[#ecf6ef]"
                    >
                      {result.display_name}
                    </button>
                  ))}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={undoLastPoint}
                  className="rounded-xl border border-[#1d3557]/20 px-4 py-2 text-sm font-semibold text-[#1d3557]"
                >
                  Undo Last Pin
                </button>
                <button
                  type="button"
                  onClick={clearPolygon}
                  className="rounded-xl border border-[#1d3557]/20 px-4 py-2 text-sm font-semibold text-[#1d3557]"
                >
                  Clear Pins
                </button>
                <button
                  type="button"
                  onClick={closePolygon}
                  className="rounded-xl bg-[#264653] px-4 py-2 text-sm font-semibold text-white"
                >
                  Close Shape
                </button>
              </div>

              <div className="overflow-hidden rounded-2xl border border-[#1d3557]/15">
                <LandPolygonMap
                  mapCenter={mapCenter}
                  points={points}
                  isPolygonClosed={isPolygonClosed}
                  onAddPoint={addMapPoint}
                />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="flex flex-col gap-2 text-sm font-medium text-[#1d3557]">
                  Location
                  <input
                    value={locationName}
                    onChange={(event) => setLocationName(event.target.value)}
                    className="rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
                    placeholder="Selected location"
                    required
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm font-medium text-[#1d3557]">
                  Acres
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={acreage}
                    onChange={(event) => setAcreage(event.target.value)}
                    className="rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
                    placeholder="e.g. 3.5"
                    required
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm font-medium text-[#1d3557]">
                  Crop Type
                  <input
                    list="crop-type-options"
                    value={cropType}
                    onChange={(event) => setCropType(event.target.value)}
                    className="rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
                    placeholder="Search crop category"
                    required
                  />
                  <datalist id="crop-type-options">
                    {CROP_OPTIONS.map((option) => (
                      <option key={option} value={option} />
                    ))}
                  </datalist>
                </label>
                <label className="flex flex-col gap-2 text-sm font-medium text-[#1d3557]">
                  Verification Document
                  <input
                    ref={fileInputRef}
                    type="file"
                    onChange={(event) => setDocumentFile(event.target.files?.[0] ?? null)}
                    className="rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
                    required={!editingLandId}
                  />
                </label>
              </div>

              {cropType.trim().toLowerCase() === "other" && (
                <label className="flex flex-col gap-2 text-sm font-medium text-[#1d3557]">
                  Other Crop Name
                  <input
                    value={otherCrop}
                    onChange={(event) => setOtherCrop(event.target.value)}
                    className="rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
                    placeholder="Enter crop name"
                    required
                  />
                </label>
              )}

              <div className="flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-xl bg-[#2d6a4f] px-6 py-3 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {isSubmitting
                    ? editingLandId
                      ? "Updating..."
                      : "Saving..."
                    : editingLandId
                      ? "Update Land"
                      : "Add Land"}
                </button>
                <button
                  type="button"
                  onClick={closeLandForm}
                  className="rounded-xl border border-[#1d3557]/20 px-6 py-3 text-sm font-semibold text-[#1d3557]"
                >
                  Cancel
                </button>
              </div>
            </form>
          </section>
        )}

        {statusMessage && (
          <p className="mt-5 rounded-xl border border-[#2d6a4f]/30 bg-[#e9f8ee] px-4 py-3 text-sm text-[#1b4332]">
            {statusMessage}
          </p>
        )}
        {errorMessage && (
          <p className="mt-5 rounded-xl border border-[#d62828]/30 bg-[#fff1f2] px-4 py-3 text-sm text-[#b02a37]">
            {errorMessage}
          </p>
        )}
      </section>

      {passwordModal && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-xl font-bold text-[#1b4332]">
              {passwordModal.mode === "update" ? "Confirm Update" : "Confirm Delete"}
            </h3>
            <p className="mt-2 text-sm text-[#354f52]">
              Enter your password to{" "}
              {passwordModal.mode === "update" ? "edit" : "delete"} this land at{" "}
              {passwordModal.land.location_name}.
            </p>

            <form className="mt-4 grid gap-3" onSubmit={handleProtectedAction}>
              <input
                type="password"
                value={passwordInput}
                onChange={(event) => setPasswordInput(event.target.value)}
                className="rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
                placeholder="Enter password"
                required
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={isHandlingPasswordAction}
                  className="rounded-xl bg-[#2d6a4f] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {isHandlingPasswordAction ? "Checking..." : "Continue"}
                </button>
                <button
                  type="button"
                  onClick={closePasswordModal}
                  className="rounded-xl border border-[#1d3557]/20 px-4 py-2 text-sm font-semibold text-[#1d3557]"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {mapPreviewLand && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 px-4">
          <div className="w-full max-w-3xl rounded-2xl bg-white p-5 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xl font-bold text-[#1b4332]">Location Map</h3>
              <button onClick={() => setMapPreviewLand(null)} className="rounded-lg border border-[#1d3557]/20 px-3 py-1 text-sm font-semibold text-[#1d3557]">Close</button>
            </div>
            <LeaseFeedMap
              locationName={mapPreviewLand.location_name}
              polygonGeoJson={mapPreviewLand.polygon_geojson}
              centerLat={null}
              centerLng={null}
            />
          </div>
        </div>
      )}
    </main>
  );
}
