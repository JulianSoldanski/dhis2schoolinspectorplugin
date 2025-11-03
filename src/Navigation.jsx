import React from "react";
import { Menu, MenuItem } from "@dhis2/ui";

//sidebar

export function Navigation(props) {
  return (
    <Menu>
      <MenuItem
        label="Home"
        active={props.activePage == "Home"}
        onClick={() => props.activePageHandler("Home")}
      />
      <MenuItem
        label="Inspection Form"
        active={props.activePage == "Inspection Form"}
        onClick={() => props.activePageHandler("Inspection Form")}
      />
      <MenuItem
          label="Visit Planner"
          active={props.activePage == "Visit Planner"}
          onClick={() => props.activePageHandler("Visit Planner")}
        />
        <MenuItem
          label="Analytics"
          active={props.activePage == "Analytics"}
          onClick={() => props.activePageHandler("Analytics")}
        />
    </Menu>
  );
}
