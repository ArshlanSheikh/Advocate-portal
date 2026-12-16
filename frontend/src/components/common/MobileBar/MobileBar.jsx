import { Link } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { useAuth } from "../../../hooks/useAuth.js";
import styles from "./MobileBar.module.css";

const MobileBar = () => {
  const { isAuthenticated } = useAuth();

  return (
    <nav className={styles.mobilebar} aria-label="Mobile Quick Navigation">
      <Link to={PATHS.HOME}><b>&#8962;</b>Home</Link>
      <Link to={PATHS.NOTICES}><b>&#9782;</b>Notices</Link>
      <Link to={PATHS.DIRECTORY}><b>&#9787;</b>Members</Link>
      <Link to={isAuthenticated ? PATHS.MEMBER_DASHBOARD : PATHS.LOGIN}>
        <b>&#8677;</b>{isAuthenticated ? "Portal" : "Login"}
      </Link>
    </nav>
  );
};

export default MobileBar;
