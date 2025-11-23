import { CircularLoader, CenteredContent, NoticeBox } from '@dhis2/ui'
import PropTypes from 'prop-types'
import React from 'react'
import './LoadingErrorWrapper.css'

/**
 * LoadingErrorWrapper - A reusable wrapper for handling loading and error states
 *
 * @param {boolean} loading - Whether data is loading
 * @param {object} error - Error object if error occurred
 * @param {string} loadingMessage - Optional custom loading message
 * @param {string} errorTitle - Optional custom error title
 * @param {React.ReactNode} children - Content to render when not loading and no error
 */
export function LoadingErrorWrapper({
    loading,
    error,
    loadingMessage = 'Loading...',
    errorTitle = 'Error loading data',
    children,
}) {
    if (loading) {
        return (
            <CenteredContent>
                <CircularLoader />
                {loadingMessage && (
                    <p className="loading-message">{loadingMessage}</p>
                )}
            </CenteredContent>
        )
    }

    if (error) {
        return (
            <CenteredContent>
                <NoticeBox error title={errorTitle}>
                    {error.message ||
                        'Something went wrong while loading data. Please refresh the page or contact your administrator if the problem persists.'}
                </NoticeBox>
            </CenteredContent>
        )
    }

    return <>{children}</>
}

LoadingErrorWrapper.propTypes = {
    children: PropTypes.node,
    error: PropTypes.object,
    errorTitle: PropTypes.string,
    loading: PropTypes.bool,
    loadingMessage: PropTypes.string,
}
