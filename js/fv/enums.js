/* The enums of the original (app/Enums), with their labels translated on use. */
(function () {
    'use strict';

    var FV = window.FV;

    function make(cases, extra) {
        var E = {
            cases: cases.map(function (c) { return c[0]; }),
            label: function (v) {
                for (var i = 0; i < cases.length; i++) if (cases[i][0] === v) return FV.__(cases[i][1]);
                return v === null || v === undefined ? '' : String(v);
            },
            /** labelFor() */
            labelFor: function (v) { return E.label(v); },
            has: function (v) { return E.cases.indexOf(v) >= 0; },
            /** [[value, label]] in order. */
            options: function () { return cases.map(function (c) { return [c[0], FV.__(c[1])]; }); }
        };
        return Object.assign(E, extra || {});
    }

    var Enum = FV.Enum = {};

    Enum.ValuationStatus = make([
        ['new', 'New'], ['in_progress', 'In progress'], ['review', 'Awaiting approval'], ['completed', 'Completed'], ['cancelled', 'Cancelled']
    ], {
        tone: function (v) { return { 'new': 'info', in_progress: 'warning', review: 'brand', completed: 'success', cancelled: 'muted' }[v] || 'info'; }
    });

    var PURPOSE = [
        ['collateral', 'Bank loan collateral'], ['sale', 'Purchase and sale'], ['notary', 'Notarial actions (inheritance, gift)'],
        ['court', 'For court'], ['insurance', 'Insurance'], ['charter_capital', 'Contribution to charter capital'],
        ['accounting', 'Accounting and balance sheet'], ['lease', 'Lease'], ['compensation', 'Compensation for seized property'],
        ['damage', 'Determining damage'], ['other', 'Other'], ['zero_privatization', 'Privatisation at zero value'],
        ['liquidation', 'Liquidation value'], ['investment', 'Determining the investment value'], ['privatization', 'Privatisation'],
        ['business', 'Determining the value of a business'], ['balance', 'Taking onto the balance sheet'], ['inheritance', 'Inheritance'],
        ['tax', 'Taxation'], ['value', 'Determining the value']
    ];
    Enum.ValuationPurpose = make(PURPOSE, {
        portalLabel: function (v) {
            return {
                collateral: FV.__('Pledge as collateral'), charter_capital: FV.__('Forming the charter fund'), sale: FV.__('Sale'),
                damage: FV.__('Determining the amount of material damage caused')
            }[v] || Enum.ValuationPurpose.label(v);
        },
        shortLabel: function (v) { return v === 'collateral' ? FV.__('Pledge') : Enum.ValuationPurpose.portalLabel(v); },
        portalOptions: function (current) {
            var order = ['collateral', 'zero_privatization', 'liquidation', 'investment', 'privatization', 'charter_capital', 'business', 'sale', 'balance', 'damage', 'inheritance', 'tax', 'value'];
            var o = order.map(function (v) { return [v, Enum.ValuationPurpose.portalLabel(v)]; });
            if (current && order.indexOf(current) < 0 && Enum.ValuationPurpose.has(current)) o.push([current, Enum.ValuationPurpose.label(current)]);
            return o;
        }
    });

    Enum.ValuationApproach = make([['cost', 'Cost approach'], ['comparative', 'Comparative approach'], ['income', 'Income approach']], {
        short: function (v) { return FV.__({ cost: 'Cost', comparative: 'Comparative', income: 'Income' }[v] || v); },
        column: function (v) { return 'value_' + v; }
    });

    Enum.PersonRole = make([['owner', 'Owner'], ['customer', 'Customer'], ['representative', 'Representative'], ['pledgee', 'Pledgee (bank)']]);

    Enum.ClientType = make([['individual', 'Individual'], ['legal', 'Legal entity']], {
        plural: function (v) { return FV.__(v === 'legal' ? 'Legal entities' : 'Individuals'); }
    });

    Enum.RealEstateKind = make([['nonresidential', 'Non-residential'], ['residential', 'Residential']], {
        icon: function (v) { return v === 'residential' ? 'house' : 'building'; }
    });

    Enum.UserRole = make([['admin', 'Administrator'], ['appraiser', 'Appraiser'], ['operator', 'Operator']]);

    Enum.AssetCategory = make([
        ['equipment', 'Equipment'], ['machinery', 'Machines and production lines'], ['special_vehicles', 'Special machinery'],
        ['agricultural', 'Agricultural machinery'], ['computers', 'Computers and office equipment'], ['furniture', 'Furniture and inventory'],
        ['goods', 'Goods and materials'], ['other', 'Other']
    ]);

    Enum.OtherAssetCategory = make([
        ['business', 'Business (enterprise)'], ['shares', 'Shares and stakes'], ['intangible', 'Intangible assets'], ['land_rights', 'Land use rights'],
        ['unfinished_construction', 'Unfinished construction'], ['livestock', 'Livestock and plantations'], ['jewelry', 'Jewelry and art'], ['other', 'Other']
    ]);

    Enum.FuelType = make([
        ['petrol', 'Petrol'], ['methane', 'Petrol / methane'], ['propane', 'Petrol / propane'], ['diesel', 'Diesel'], ['electric', 'Electric'], ['hybrid', 'Hybrid']
    ]);

    Enum.DamageItemType = make([
        ['part', 'Spare parts'], ['small_part', 'Small parts'], ['labor', 'Repair work'], ['paint', 'Paint materials'], ['other', 'Other expenses']
    ], { wearApplies: function (v) { return v === 'part'; } });

    Enum.RepairOperation = make([
        ['replace', 'Replacement'], ['repair', 'Repair'], ['paint', 'Painting'], ['remove_install', 'Removal / installation'], ['diagnostics', 'Diagnostics and adjustment']
    ]);

    Enum.RealEstateFeature = make([
        ['electricity', 'Electricity'], ['gas', 'Natural gas'], ['water', 'Water supply'], ['sewerage', 'Sewerage'], ['heating', 'Heating'],
        ['hot_water', 'Hot water'], ['internet', 'Telephone and internet'], ['elevator', 'Elevator'], ['parking', 'Parking'], ['security', 'Security'],
        ['renovated', 'Renovated'], ['furniture', 'Furniture'], ['air_conditioning', 'Air conditioning'], ['basement', 'Basement']
    ], { communications: function () { return ['electricity', 'gas', 'water', 'sewerage', 'heating', 'hot_water']; } });

    Enum.LeadStatus = make([['new', 'New'], ['contacted', 'Contacted'], ['converted', 'Became a client'], ['rejected', 'Rejected']], {
        tone: function (v) { return { 'new': 'info', contacted: 'warning', converted: 'success', rejected: 'muted' }[v] || 'info'; }
    });

    /** ValuationStep::label */
    FV.stepLabel = function (action) {
        var L = {
            submitted: 'Submitted for approval', invoiced: 'Invoice confirmed by the director', approved: 'Approved',
            returned: 'Returned for correction', reopened: 'Reopened for revaluation', cancelled: 'Cancelled', accepted: 'Act signed by the customer'
        };
        return L[action] ? FV.__(L[action]) : action;
    };
    FV.STEP_ACTIONS = ['submitted', 'invoiced', 'approved', 'returned', 'reopened', 'cancelled', 'accepted'];
})();
