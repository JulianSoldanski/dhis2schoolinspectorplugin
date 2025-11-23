import { useDataQuery } from '@dhis2/app-runtime'
import { Label, MenuItem } from '@dhis2/ui'
import PropTypes from 'prop-types'
import React, { useState, useEffect } from 'react'
import './SchoolSelector.css'
import { REGION1_UID } from '../../api/tracker.js'

const orgUnitsQuery = {
    region1: {
        resource: `organisationUnits/${REGION1_UID}`,
        params: {
            fields: 'id,name,children[id,name,children[id,name,children[id,name,children[id,name,children[id,name]]]]]',
            skipPaging: true,
        },
    },
}

export default function SchoolSelector({ selectedSchool, onSelectSchool }) {
    const { data, loading, error } = useDataQuery(orgUnitsQuery)

    const [regions, setRegions] = useState([])
    const [dropdownOpen, setDropdownOpen] = useState(false)
    const [openRegion, setOpenRegion] = useState(null)
    const [openDistrict, setOpenDistrict] = useState(null)
    const [openCluster, setOpenCluster] = useState(null)

    useEffect(() => {
        if (data?.region1) {
            const root = data.region1
            if (root && root.children) {
                const sorted = [...(root.children || [])].sort((a, b) =>
                    a.name.localeCompare(b.name)
                )
                setRegions(sorted)
            }
        }
    }, [data])

    const handleRegionClick = (region) => {
        setOpenRegion(openRegion?.id === region.id ? null : region)
        setOpenDistrict(null)
        setOpenCluster(null)
    }

    const handleDistrictClick = (district) => {
        setOpenDistrict(openDistrict?.id === district.id ? null : district)
        setOpenCluster(null)
    }

    const handleClusterClick = (cluster) => {
        if (!Array.isArray(cluster.children) || cluster.children.length === 0) {
            handleSchoolClick(cluster)
        } else {
            setOpenCluster(openCluster?.id === cluster.id ? null : cluster)
        }
    }

    const handleSchoolClick = (school) => {
        onSelectSchool({
            id: school.id,
            name: school.name,
            isSchool: true,
        })
        setDropdownOpen(false)
    }

    if (loading) {
        return <p>Loading schools...</p>
    }
    if (error) {
        return (
            <p>
                Unable to load schools. Please refresh the page or contact your
                administrator if the problem persists.
            </p>
        )
    }

    return (
        <div className="school-selector">
            <Label className="menu-label">Select School:</Label>

            {/* Input-like dropdown box */}
            <div
                className="school-select-box"
                onClick={() => setDropdownOpen((prev) => !prev)}
            >
                {selectedSchool ? selectedSchool.name : 'Choose a school'}
                <span className="arrow">{dropdownOpen ? '▲' : '▼'}</span>
            </div>

            {/* Dropdown list */}
            {dropdownOpen && (
                <>
                    <div
                        className="tree-backdrop"
                        onClick={() => setDropdownOpen(false)}
                    />
                    <div className="menu-container">
                        {regions.length > 0 ? (
                            regions.map((region) => (
                                <div
                                    key={region.id}
                                    className="menu-level region"
                                >
                                    <div className="menu-item-wrapper level-1">
                                        <MenuItem
                                            label={region.name}
                                            onClick={() =>
                                                handleRegionClick(region)
                                            }
                                            className="menu-item1"
                                        />
                                    </div>

                                    {openRegion?.id === region.id &&
                                        region.children?.map((district) => (
                                            <div
                                                key={district.id}
                                                className="menu-level district"
                                            >
                                                <div className="menu-item-wrapper level-2">
                                                    <MenuItem
                                                        label={district.name}
                                                        onClick={() =>
                                                            handleDistrictClick(
                                                                district
                                                            )
                                                        }
                                                        className="menu-item2"
                                                    />
                                                </div>

                                                {openDistrict?.id ===
                                                    district.id &&
                                                    district.children?.map(
                                                        (cluster) => (
                                                            <div
                                                                key={cluster.id}
                                                                className="menu-level cluster"
                                                            >
                                                                <div className="menu-item-wrapper level-3">
                                                                    <MenuItem
                                                                        label={
                                                                            cluster.name
                                                                        }
                                                                        onClick={() =>
                                                                            handleClusterClick(
                                                                                cluster
                                                                            )
                                                                        }
                                                                        className="menu-item3"
                                                                    />
                                                                </div>

                                                                {openCluster?.id ===
                                                                    cluster.id &&
                                                                    cluster.children?.map(
                                                                        (
                                                                            school
                                                                        ) => (
                                                                            <div
                                                                                key={
                                                                                    school.id
                                                                                }
                                                                                className="menu-item-wrapper level-4"
                                                                            >
                                                                                <MenuItem
                                                                                    label={
                                                                                        school.name
                                                                                    }
                                                                                    onClick={() =>
                                                                                        handleSchoolClick(
                                                                                            school
                                                                                        )
                                                                                    }
                                                                                    className={`menu-item4 ${
                                                                                        selectedSchool?.id ===
                                                                                        school.id
                                                                                            ? 'selected'
                                                                                            : ''
                                                                                    }`}
                                                                                />
                                                                            </div>
                                                                        )
                                                                    )}
                                                            </div>
                                                        )
                                                    )}
                                            </div>
                                        ))}
                                </div>
                            ))
                        ) : (
                            <p className="no-options-message">
                                No regions found. Loading...
                            </p>
                        )}
                    </div>
                </>
            )}
        </div>
    )
}

SchoolSelector.propTypes = {
    onSelectSchool: PropTypes.func.isRequired,
    selectedSchool: PropTypes.shape({
        id: PropTypes.string,
        isSchool: PropTypes.bool,
        name: PropTypes.string,
        path: PropTypes.string,
    }),
}
