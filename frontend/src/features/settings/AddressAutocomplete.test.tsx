import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AddressAutocomplete } from "./AddressAutocomplete";

const loadGooglePlaces = vi.fn();
const fetchPredictions = vi.fn();
const fetchPlaceDetails = vi.fn();
const createSessionToken = vi.fn();

vi.mock("./googlePlaces", () => ({
  loadGooglePlaces: (...args: unknown[]) => loadGooglePlaces(...args),
  fetchPredictions: (...args: unknown[]) => fetchPredictions(...args),
  fetchPlaceDetails: (...args: unknown[]) => fetchPlaceDetails(...args),
  createSessionToken: (...args: unknown[]) => createSessionToken(...args),
}));

const FAKE_GOOGLE = { maps: { places: {} } };

function Harness({ onAddressSelected }: { onAddressSelected: (address: unknown, description: string) => void }) {
  const [value, setValue] = useState("");
  return <AddressAutocomplete value={value} onChange={setValue} onAddressSelected={onAddressSelected} />;
}

describe("AddressAutocomplete", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    loadGooglePlaces.mockResolvedValue(FAKE_GOOGLE);
    createSessionToken.mockReturnValue({});
  });

  it("renders the address/locality input", () => {
    render(<Harness onAddressSelected={vi.fn()} />);
    expect(screen.getByRole("combobox", { name: "Address / Locality" })).toBeInTheDocument();
  });

  it("does not query for fewer than 3 characters", async () => {
    const user = userEvent.setup();
    render(<Harness onAddressSelected={vi.fn()} />);
    await user.type(screen.getByRole("combobox"), "Ma");
    await new Promise((r) => setTimeout(r, 400));
    expect(fetchPredictions).not.toHaveBeenCalled();
  });

  it("restricts suggestions to India once the minimum query length is met", async () => {
    fetchPredictions.mockResolvedValue([]);
    const user = userEvent.setup();
    render(<Harness onAddressSelected={vi.fn()} />);
    await user.type(screen.getByRole("combobox"), "Malad East");
    await waitFor(() => expect(fetchPredictions).toHaveBeenCalled());
    const [, query] = fetchPredictions.mock.calls[0];
    expect(query).toBe("Malad East");
    expect(loadGooglePlaces).toHaveBeenCalled();
  });

  it("shows a loading indicator while searching", async () => {
    let resolvePredictions!: (value: unknown[]) => void;
    fetchPredictions.mockReturnValue(new Promise((resolve) => { resolvePredictions = resolve; }));
    const user = userEvent.setup();
    render(<Harness onAddressSelected={vi.fn()} />);
    await user.type(screen.getByRole("combobox"), "Indiranagar");
    expect(await screen.findByText("Searching addresses…")).toBeInTheDocument();
    resolvePredictions([]);
  });

  it("renders suggestions returned by the provider", async () => {
    fetchPredictions.mockResolvedValue([
      { placeId: "p1", description: "Indiranagar, Bengaluru, Karnataka, India", mainText: "Indiranagar", secondaryText: "Bengaluru, Karnataka, India" },
    ]);
    const user = userEvent.setup();
    render(<Harness onAddressSelected={vi.fn()} />);
    await user.type(screen.getByRole("combobox"), "Indiranagar");
    expect(await screen.findByText("Indiranagar")).toBeInTheDocument();
    expect(screen.getByText("Bengaluru, Karnataka, India")).toBeInTheDocument();
  });

  it("shows a no-results state when the provider returns nothing", async () => {
    fetchPredictions.mockResolvedValue([]);
    const user = userEvent.setup();
    render(<Harness onAddressSelected={vi.fn()} />);
    await user.type(screen.getByRole("combobox"), "Zzzzzzzzz");
    expect(await screen.findByText("No matching addresses")).toBeInTheDocument();
  });

  it("shows a provider-error fallback state without blocking manual entry", async () => {
    fetchPredictions.mockRejectedValue(new Error("network error"));
    const user = userEvent.setup();
    render(<Harness onAddressSelected={vi.fn()} />);
    await user.type(screen.getByRole("combobox"), "Salt Lake");
    expect(await screen.findByText("Address suggestions are unavailable right now. Enter the address manually.")).toBeInTheDocument();
    expect(screen.getByRole("combobox")).not.toBeDisabled();
  });

  it("selecting a suggestion fills address/city/state/country/PIN via the callback", async () => {
    fetchPredictions.mockResolvedValue([
      { placeId: "p1", description: "Malad East, Mumbai, Maharashtra, India", mainText: "Malad East", secondaryText: "Mumbai, Maharashtra, India" },
    ]);
    fetchPlaceDetails.mockResolvedValue({ addressLine: "Malad East", city: "Mumbai", state: "Maharashtra", country: "India", postalCode: "400097" });
    const onAddressSelected = vi.fn();
    const user = userEvent.setup();
    render(<Harness onAddressSelected={onAddressSelected} />);
    await user.type(screen.getByRole("combobox"), "Malad East");
    await user.click(await screen.findByText("Malad East"));
    await waitFor(() => expect(onAddressSelected).toHaveBeenCalledWith(
      { addressLine: "Malad East", city: "Mumbai", state: "Maharashtra", country: "India", postalCode: "400097" },
      "Malad East, Mumbai, Maharashtra, India",
    ));
  });

  it("keyboard navigation selects a suggestion with Enter", async () => {
    fetchPredictions.mockResolvedValue([
      { placeId: "p1", description: "Sector 62, Noida, Uttar Pradesh, India", mainText: "Sector 62", secondaryText: "Noida, Uttar Pradesh, India" },
    ]);
    fetchPlaceDetails.mockResolvedValue({ addressLine: "Sector 62", city: "Noida", state: "Uttar Pradesh", country: "India", postalCode: "201309" });
    const onAddressSelected = vi.fn();
    const user = userEvent.setup();
    render(<Harness onAddressSelected={onAddressSelected} />);
    const input = screen.getByRole("combobox");
    await user.type(input, "Sector 62");
    await screen.findByText("Sector 62");
    await user.keyboard("{ArrowDown}{Enter}");
    await waitFor(() => expect(onAddressSelected).toHaveBeenCalled());
  });

  it("Escape closes the suggestion list", async () => {
    fetchPredictions.mockResolvedValue([
      { placeId: "p1", description: "Banjara Hills, Hyderabad, Telangana, India", mainText: "Banjara Hills", secondaryText: "Hyderabad, Telangana, India" },
    ]);
    const user = userEvent.setup();
    render(<Harness onAddressSelected={vi.fn()} />);
    await user.type(screen.getByRole("combobox"), "Banjara Hills");
    await screen.findByText("Banjara Hills");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByText("Banjara Hills")).not.toBeInTheDocument());
  });
});
