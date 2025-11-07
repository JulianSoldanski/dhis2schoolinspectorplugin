import React from 'react'
import {
    ReactFinalForm,
    InputFieldFF,
    Button,
    SingleSelectFieldFF,
    hasValue,
    number,
    composeValidators,
    Box,
    Card,
    CenteredContent,
    NoticeBox,
} from '@dhis2/ui'
import { useDataMutation } from '@dhis2/app-runtime'
import './Analytics.css'

//Optional: charts comparing school performance over time

export function Analytics(props) {
    return (
        <Box className="box-padding-24">
            <CenteredContent>
                <Box maxWidth="1200px">
                    <h1>Analytics</h1>
                    <Card>
                        <Box className="box-padding-16">
                            <NoticeBox title="Coming Soon">
                                Optional: charts comparing school performance over time
                            </NoticeBox>
                        </Box>
                    </Card>
                </Box>
            </CenteredContent>
        </Box>
    )
}