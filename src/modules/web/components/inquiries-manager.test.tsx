// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/ui";
import { InquiriesManager } from "./inquiries-manager";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("../actions/inquiry-actions", () => ({
  markInquiryReadAction: async () => ({ ok: true }),
  deleteInquiryAction: async () => ({ ok: true }),
}));

afterEach(cleanup);

describe("InquiriesManager", () => {
  it("muestra el mensaje de un tercero como texto: nunca como HTML", () => {
    const { container } = render(
      <ToastProvider>
        <InquiriesManager
          inquiries={[
            {
              id: "1",
              name: "<b>Ana</b>",
              email: "ana@ejemplo.com",
              phone: null,
              message: '<script>alert(1)</script><img src=x onerror="alert(1)">',
              read: false,
              createdAt: "2026-11-30T15:00:00.000Z",
            },
          ]}
        />
      </ToastProvider>,
    );
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("b")).toBeNull();
    expect(screen.getByText(/<script>alert\(1\)<\/script>/)).toBeInTheDocument();
    expect(screen.getByText("Nueva")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "ana@ejemplo.com" })).toHaveAttribute(
      "href",
      "mailto:ana@ejemplo.com",
    );
  });

  it("sin consultas lo dice", () => {
    render(
      <ToastProvider>
        <InquiriesManager inquiries={[]} />
      </ToastProvider>,
    );
    expect(screen.getByText("Todavía no hay consultas")).toBeInTheDocument();
  });
});
