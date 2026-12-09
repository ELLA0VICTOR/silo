// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";

/// @title Erc8004Bootstrap
/// @notice First implementation behind each ERC-8004 registry proxy. It is the upstream MinimalUUPS placeholder
///         with one change: the owner is a constructor-free initialize argument instead of the upstream team's
///         hard-coded address, so anyone can deploy their own registries. The proxy is then upgraded to the
///         unmodified upstream implementation, whose initialize() is reinitializer(2) and onlyOwner.
/// @dev Storage matches upstream: identityRegistry lives in slot 0, outside the ERC-7201 namespaces.
contract Erc8004Bootstrap is OwnableUpgradeable, UUPSUpgradeable {
    address private _identityRegistry;

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(address identityRegistry_, address owner_) public initializer {
        __Ownable_init(owner_);
        __UUPSUpgradeable_init();
        _identityRegistry = identityRegistry_;
    }

    function _authorizeUpgrade(address) internal override onlyOwner {}
}
