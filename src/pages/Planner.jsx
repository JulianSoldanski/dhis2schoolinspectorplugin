import React from 'react'
import {
    ReactFinalForm,
    InputFieldFF,
    Button,
    SingleSelectFieldFF,
    hasValue,
    number,
    composeValidators,
} from '@dhis2/ui'

import { useDataMutation } from '@dhis2/app-runtime'

//(If using visit planner) Optional page for planning school visits

export function Planner(props) {


    return (
        <div>
            <h1>Optional: map/table of schools needing inspection</h1>
        </div>
    )
}