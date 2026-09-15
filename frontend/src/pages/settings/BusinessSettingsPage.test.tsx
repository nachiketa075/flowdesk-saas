import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BusinessSettingsPage } from "./BusinessSettingsPage";
import { AUDIT_ACTIONS } from "@/features/auditLogs/constants";

const useSettingsMock = vi.fn();
const mutateAsync = vi.fn();
const hasPermission = vi.fn();
const success = vi.fn();
const toastError = vi.fn();
const pincodeMutate = vi.fn();
const usePincodeLookupMock = vi.fn();

vi.mock("@/features/settings/hooks", () => ({
  useBusinessSettings: () => useSettingsMock(),
  useUpdateBusinessSettings: () => ({ mutateAsync, isPending: false }),
  usePincodeLookup: () => usePincodeLookupMock(),
}));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ hasPermission }) }));
vi.mock("@/context/ToastContext", () => ({ useToast: () => ({ success, error: toastError }) }));

const settings = {
  id: "business-1", name: "FlowDesk", legal_name: "FlowDesk Ltd", email: "hello@flowdesk.test", phone: "12345",
  address: "1 Main Street", city: "Pune", state: "Maharashtra", country: "India", postal_code: "411001", tax_id: "GST-1", currency: "USD",
  allow_backorder: false, low_stock_notifications_enabled: true, default_tax_rate: 18,
  created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z",
};

describe("BusinessSettingsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hasPermission.mockImplementation((permission: string) => permission === "settings:update");
    useSettingsMock.mockReturnValue({ data: settings, isLoading: false, isError: false, refetch: vi.fn() });
    mutateAsync.mockImplementation(async (payload) => ({ ...settings, ...payload }));
    usePincodeLookupMock.mockReturnValue({ mutate: pincodeMutate, isPending: false, isSuccess: false });
  });

  it("loads and renders real backend values with save disabled when unchanged", async () => {
    render(<BusinessSettingsPage />);
    expect(await screen.findByDisplayValue("FlowDesk")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Pune")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Low-stock notifications" })).toBeChecked();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("shows a loading skeleton without empty inputs", () => {
    useSettingsMock.mockReturnValue({ data: undefined, isLoading: true, isError: false, refetch: vi.fn() });
    render(<BusinessSettingsPage />);
    expect(screen.getByLabelText("Loading business settings")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("shows a recoverable load error", async () => {
    const refetch = vi.fn();
    useSettingsMock.mockReturnValue({ data: undefined, isLoading: false, isError: true, refetch });
    render(<BusinessSettingsPage />);
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it("sends only changed editable fields and confirms a successful save", async () => {
    const user = userEvent.setup();
    render(<BusinessSettingsPage />);
    const city = await screen.findByLabelText("City");
    await user.clear(city); await user.type(city, "Mumbai");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ city: "Mumbai" }));
    expect(success).toHaveBeenCalledWith("Business settings saved");
  });

  it("validates fields and does not save invalid data", async () => {
    const user = userEvent.setup();
    render(<BusinessSettingsPage />);
    const email = await screen.findByLabelText("Email");
    await user.clear(email); await user.type(email, "not-an-email");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Enter a valid email address")).toBeInTheDocument();
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("returns to a clean state when an edit is restored", async () => {
    const user = userEvent.setup(); render(<BusinessSettingsPage />);
    const name = await screen.findByLabelText("Business name");
    await user.type(name, "x"); expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
    await user.clear(name); await user.type(name, "FlowDesk");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("makes the form read-only without settings:update", async () => {
    hasPermission.mockReturnValue(false); render(<BusinessSettingsPage />);
    expect(await screen.findByText("You have read-only access to these settings.")).toBeInTheDocument();
    expect(screen.getByLabelText("Business name")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument();
  });

  it("saves both preference toggles", async () => {
    const user = userEvent.setup(); render(<BusinessSettingsPage />);
    await user.click(await screen.findByRole("checkbox", { name: "Allow backorders" }));
    await user.click(screen.getByRole("checkbox", { name: "Low-stock notifications" }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ allow_backorder: true, low_stock_notifications_enabled: false }));
  });

  it("reports backend save errors", async () => {
    mutateAsync.mockRejectedValueOnce(new Error("Server unavailable"));
    const user = userEvent.setup(); render(<BusinessSettingsPage />);
    await user.type(await screen.findByLabelText("Phone"), "6");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith("Could not save business settings", "Server unavailable"));
  });

  it("includes the business settings action in audit filters", () => {
    expect(AUDIT_ACTIONS).toContain("update_business_settings");
  });

  it("does not invent a postal code when none is saved", async () => {
    useSettingsMock.mockReturnValue({ data: { ...settings, postal_code: null }, isLoading: false, isError: false, refetch: vi.fn() });
    render(<BusinessSettingsPage />);
    const pin = await screen.findByLabelText("PIN Code");
    expect(pin).toHaveValue("");
  });

  it("does not trigger a PIN lookup for a partial or invalid PIN", async () => {
    const user = userEvent.setup();
    render(<BusinessSettingsPage />);
    const pin = await screen.findByLabelText("PIN Code");
    await user.clear(pin);
    await user.type(pin, "4000");
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(pincodeMutate).not.toHaveBeenCalled();
  });

  it("looks up a valid 6-digit PIN and fills city/state/country on a single match", async () => {
    pincodeMutate.mockImplementation((_code, { onSuccess }) => {
      onSuccess({ available: true, matches: [{ post_office: "Malad East", city: "Mumbai", state: "Maharashtra", country: "India", postal_code: "400097" }] });
    });
    const user = userEvent.setup();
    render(<BusinessSettingsPage />);
    const pin = await screen.findByLabelText("PIN Code");
    await user.clear(pin);
    await user.type(pin, "400097");
    await waitFor(() => expect(pincodeMutate).toHaveBeenCalledWith("400097", expect.anything()), { timeout: 1000 });
    await waitFor(() => expect(screen.getByLabelText("City")).toHaveValue("Mumbai"));
    expect(screen.getByLabelText("State")).toHaveValue("Maharashtra");
  });

  it("shows a picker for multiple PIN matches and applies the chosen one", async () => {
    pincodeMutate.mockImplementation((_code, { onSuccess }) => {
      onSuccess({
        available: true,
        matches: [
          { post_office: "Sector 62", city: "Noida", state: "Uttar Pradesh", country: "India", postal_code: "201309" },
          { post_office: "Sector 62 IT Park", city: "Noida", state: "Uttar Pradesh", country: "India", postal_code: "201309" },
        ],
      });
    });
    const user = userEvent.setup();
    render(<BusinessSettingsPage />);
    const pin = await screen.findByLabelText("PIN Code");
    await user.clear(pin);
    await user.type(pin, "201309");
    await screen.findByText("Multiple localities match this PIN code — choose one:");
    await user.click(screen.getByText("Sector 62 IT Park", { exact: false }));
    await waitFor(() => expect(screen.getByLabelText("City")).toHaveValue("Noida"));
    expect(screen.queryByText("Multiple localities match this PIN code — choose one:")).not.toBeInTheDocument();
  });

  it("shows a not-found message without blocking manual editing", async () => {
    pincodeMutate.mockImplementation((_code, { onSuccess }) => onSuccess({ available: true, matches: [] }));
    const user = userEvent.setup();
    render(<BusinessSettingsPage />);
    const pin = await screen.findByLabelText("PIN Code");
    await user.clear(pin);
    await user.type(pin, "999999");
    expect(await screen.findByText("Could not find this PIN code. You can still enter the address manually.")).toBeInTheDocument();
    const city = screen.getByLabelText("City");
    await user.clear(city);
    await user.type(city, "Wherever");
    expect(city).toHaveValue("Wherever");
  });

  it("shows an unavailable message when the PIN service fails, and keeps the form usable", async () => {
    pincodeMutate.mockImplementation((_code, { onError }) => onError(new Error("network down")));
    const user = userEvent.setup();
    render(<BusinessSettingsPage />);
    const pin = await screen.findByLabelText("PIN Code");
    await user.clear(pin);
    await user.type(pin, "400097");
    expect(await screen.findByText("PIN lookup is unavailable. You can continue manually.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  });

  it("sends postal_code in the save payload when changed", async () => {
    const user = userEvent.setup();
    render(<BusinessSettingsPage />);
    const pin = await screen.findByLabelText("PIN Code");
    await user.clear(pin);
    await user.type(pin, "560038");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ postal_code: "560038" }));
  });

  it("permission-gated: PIN code and address fields are disabled without settings:update", async () => {
    hasPermission.mockReturnValue(false);
    render(<BusinessSettingsPage />);
    expect(await screen.findByLabelText("PIN Code")).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Address / Locality" })).toBeDisabled();
  });
});
