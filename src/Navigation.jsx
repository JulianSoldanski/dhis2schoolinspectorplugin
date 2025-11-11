import {
    Menu,
    MenuItem,
    IconHome24,
    IconEdit24,
    IconCalendar24,
    IconVisualizationColumn24,
} from '@dhis2/ui'
import React from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import './Navigation.css'

//sidebar

export function Navigation() {
    const location = useLocation()
    const navigate = useNavigate()

    const isActive = (path) => location.pathname === path

    return (
        <div className="navigation-wrapper">
            <Menu>
                <MenuItem
                    label="Home"
                    icon={<IconHome24 />}
                    active={isActive('/')}
                    onClick={() => navigate('/')}
                />
                <MenuItem
                    label="Inspection Form"
                    icon={<IconEdit24 />}
                    active={isActive('/inspection')}
                    onClick={() => navigate('/inspection')}
                />
                <MenuItem
                    label="Visit Planner"
                    icon={<IconCalendar24 />}
                    active={isActive('/planner')}
                    onClick={() => navigate('/planner')}
                />
                <MenuItem
                    label="Analytics"
                    icon={<IconVisualizationColumn24 />}
                    active={isActive('/analytics')}
                    onClick={() => navigate('/analytics')}
                />
            </Menu>
        </div>
    )
}
