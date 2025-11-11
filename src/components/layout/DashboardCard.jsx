import { Card, Button } from '@dhis2/ui'
import PropTypes from 'prop-types'
import React from 'react'
import './DashboardCard.css'

/**
 * Reusable dashboard card for the home page.
 *
 * Props:
 * - title: string
 * - description: string
 * - stats: string (optional)
 * - buttonLabel: string (optional)
 * - onButtonClick: function (optional)
 */
export default function DashboardCard({
    title,
    description,
    stats,
    buttonLabel,
    onButtonClick,
}) {
    return (
        <Card className="dashboard-card">
            <div className="dashboard-card-content">
                <div className="dashboard-card-title">{title}</div>
                <div className="dashboard-card-description">{description}</div>

                {stats && <div className="dashboard-card-stats">{stats}</div>}

                {buttonLabel && onButtonClick && (
                    <div className="dashboard-card-actions">
                        <Button primary onClick={onButtonClick}>
                            {buttonLabel}
                        </Button>
                    </div>
                )}
            </div>
        </Card>
    )
}

DashboardCard.propTypes = {
    description: PropTypes.string.isRequired,
    title: PropTypes.string.isRequired,
    buttonLabel: PropTypes.string,
    stats: PropTypes.string,
    onButtonClick: PropTypes.func,
}
