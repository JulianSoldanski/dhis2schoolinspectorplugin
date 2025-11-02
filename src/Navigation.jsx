import React from "react";
import { Menu, MenuItem } from "@dhis2/ui";

//sidebar

export function Navigation(props) {
  return (
    <Menu>
      <MenuItem
        label="Browse"
        active={props.activePage == "Browse"}
        onClick={() => props.activePageHandler("Browse")}
      />
      <MenuItem
        label="Data Collaction"
        active={props.activePage == "Data Collaction"}
        onClick={() => props.activePageHandler("Data Collaction")}
      />
      <MenuItem
          label="Visit Planner"
          active={props.activePage == "Planner"}
          onClick={() => props.activePageHandler("Planner")}
        />
      <MenuItem
        label="Insert"
        active={props.activePage == "Insert"}
        onClick={() => props.activePageHandler("Insert")}
      />
        <MenuItem
          label="Test"
          active={props.activePage == "Test"}
          onClick={() => props.activePageHandler("Test")}
        />
        
        <MenuItem
          label="Resource Count"
          active={props.activePage == "ResourceCount"}
          onClick={() => props.activePageHandler("ResourceCount")}
        />
        <MenuItem
          label="Analytics"
          active={props.activePage == "Analytics"}
          onClick={() => props.activePageHandler("Analytics")}
        />
    </Menu>
  );
}
