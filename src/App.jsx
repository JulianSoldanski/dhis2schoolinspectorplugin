import { CssVariables } from '@dhis2/ui'
import React from 'react'
import {
    BrowserRouter as Router,
    Routes,
    Route,
    Navigate,
} from 'react-router-dom'
import classes from './App.module.css'
import { Navigation } from './Navigation.jsx'
import { Home } from './pages/Home/Home.jsx'
import { InspectionForm } from './pages/InspectionForm/InspectionForm.jsx'

//Main app component (routing, layout)

function MyApp() {
    return (
        <Router>
            <CssVariables />
            <div className={classes.container}>
                <div className={classes.left}>
                    <Navigation />
                </div>
                <div className={classes.right}>
                    <Routes>
                        <Route path="/" element={<Home />} />
                        <Route
                            path="/inspection"
                            element={<InspectionForm />}
                        />
                        <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                </div>
            </div>
        </Router>
    )
}

export default MyApp
