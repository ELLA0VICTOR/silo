// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

// Compiles the unmodified OpenZeppelin proxy used in front of the ERC-8004 registries, so deploy scripts get its artifact.
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
