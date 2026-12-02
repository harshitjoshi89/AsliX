import "./globals.css";
import Workspace from "../components/Workspace";
export const metadata = {
  title: "AsliX | Clarity before you click",
  description:
    "Explainable message and link analysis using Claim–Domain–Action checks.",
};
export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <Workspace>{children}</Workspace>
      </body>
    </html>
  );
}
