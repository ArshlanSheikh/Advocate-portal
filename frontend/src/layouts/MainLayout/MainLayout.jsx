import { Outlet } from "react-router-dom";
import Header from "../../components/common/Header/Header.jsx";
import Footer from "../../components/common/Footer/Footer.jsx";
import MobileBar from "../../components/common/MobileBar/MobileBar.jsx";

const MainLayout = ({ settings }) => {
  return (
    <div style={{ minHeight: "100dvh", display: "flex", flexDirection: "column" }}>
      <Header settings={settings} />

      <main style={{ flex: 1 }}>
        <Outlet />
      </main>

      <Footer settings={settings} />

      <MobileBar />
    </div>
  );
};

export default MainLayout;
