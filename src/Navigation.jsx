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
        label="Insert"
        active={props.activePage == "Insert"}
        onClick={() => props.activePageHandler("Insert")}
      />
        <MenuItem
          label="Test"
          active={props.activePage == "Test"}
          onClick={() => props.activePageHandler("Test")}
        />
    </Menu>
  );
}
