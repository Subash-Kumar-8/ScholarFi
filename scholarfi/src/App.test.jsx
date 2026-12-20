import { render, screen } from "@testing-library/react";
import App from "./App.jsx";

test("renders the ScholarFi landing page", () => {
  render(<App />);
  expect(screen.getByRole("heading", { name: /fund research/i })).toBeInTheDocument();
  expect(screen.getAllByRole("link", { name: /join as a scholar/i }).length).toBeGreaterThan(0);
  expect(screen.getByRole("link", { name: /invest in research/i })).toBeInTheDocument();
});
