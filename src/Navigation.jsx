import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Menu, MenuItem } from "@dhis2/ui";

//sidebar

export function Navigation() {
  const location = useLocation();
  const navigate = useNavigate();

  const isActive = (path) => location.pathname === path;

  return (
    <Menu>
      <MenuItem
        label="Home"
        active={isActive("/")}
        onClick={() => navigate("/")}
      />
      <MenuItem
        label="Inspection Form"
        active={isActive("/inspection")}
        onClick={() => navigate("/inspection")}
      />
      <MenuItem
        label="Visit Planner"
        active={isActive("/planner")}
        onClick={() => navigate("/planner")}
      />
      <MenuItem
        label="Analytics"
        active={isActive("/analytics")}
        onClick={() => navigate("/analytics")}
      />
    </Menu>
  );
}
